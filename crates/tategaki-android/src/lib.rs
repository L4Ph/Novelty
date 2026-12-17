//! JNI bridge for Novelty's `TategakiView` (a `SurfaceView` in the Flutter
//! Android app). Renders the episode markup through the wgpu renderer.
//!
//! Touch input only updates the shared scroll/page state on the UI thread; a
//! dedicated render thread coalesces moves and presents at vsync, so a burst
//! of touch events never blocks on swapchain acquisition.

#![cfg(target_os = "android")]

use core::future::Future;
use core::pin::pin;
use core::task::{Context, Poll, Waker};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::JoinHandle;

use jni::JNIEnv;
use jni::objects::{JObject, JString};
use jni::sys::{jboolean, jfloat, jint, jlong};
use log::{error, info};
use raw_window_handle::{
    DisplayHandle, HandleError, HasDisplayHandle, HasWindowHandle, WindowHandle,
};
use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{Layout, LayoutParams, layout_vertical};
use tategaki_render::font::Font;
use tategaki_render::gpu::Renderer;
use tategaki_render::scene::{Scene, SceneCache};

const FONT_PATH: &str = "/system/fonts/NotoSerifCJK-Regular.ttc";

/// `ndk::NativeWindow` plus the Android display handle `wgpu` asks for.
struct WindowTarget {
    window: ndk::native_window::NativeWindow,
}

impl HasWindowHandle for WindowTarget {
    fn window_handle(&self) -> Result<WindowHandle<'_>, HandleError> {
        self.window.window_handle()
    }
}

impl HasDisplayHandle for WindowTarget {
    fn display_handle(&self) -> Result<DisplayHandle<'_>, HandleError> {
        Ok(DisplayHandle::android())
    }
}

fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let waker = Waker::noop();
    let mut cx = Context::from_waker(waker);
    loop {
        match future.as_mut().poll(&mut cx) {
            Poll::Ready(output) => return output,
            Poll::Pending => std::thread::yield_now(),
        }
    }
}

/// State shared between the UI thread (JNI calls) and the render thread.
struct Shared {
    window: Option<ndk::native_window::NativeWindow>,
    epoch: u64,
    rendered_epoch: u64,
    width: u32,
    height: u32,
    text: String,
    font_size: f32,
    line_height: f32,
    ink: [f32; 4],
    paper: [f32; 4],
    background: [f32; 4],
    page_flip: bool,
    page: usize,
    scroll: f32,
    generation: u64,
    benchmark: bool,
    dirty: bool,
    exit: bool,
}

impl Default for Shared {
    fn default() -> Self {
        Self {
            window: None,
            epoch: 0,
            rendered_epoch: 0,
            width: 0,
            height: 0,
            text: String::new(),
            font_size: 36.0,
            line_height: 1.8,
            ink: [0.0, 0.0, 0.0, 1.0],
            paper: [1.0, 0.99, 0.96, 1.0],
            background: [0.86, 0.84, 0.80, 1.0],
            page_flip: false,
            page: 0,
            scroll: 0.0,
            generation: 1,
            benchmark: false,
            dirty: false,
            exit: false,
        }
    }
}

struct View {
    shared: Arc<(Mutex<Shared>, Condvar)>,
    thread: Option<JoinHandle<()>>,
}

struct Snapshot {
    window: Option<ndk::native_window::NativeWindow>,
    epoch: u64,
    width: u32,
    height: u32,
    text: String,
    font_size: f32,
    line_height: f32,
    ink: [f32; 4],
    paper: [f32; 4],
    background: [f32; 4],
    page_flip: bool,
    page: usize,
    scroll: f32,
    generation: u64,
    benchmark: bool,
}

impl Snapshot {
    fn take(shared: &Shared) -> Self {
        Self {
            window: shared.window.clone(),
            epoch: shared.epoch,
            width: shared.width,
            height: shared.height,
            text: shared.text.clone(),
            font_size: shared.font_size,
            line_height: shared.line_height,
            ink: shared.ink,
            paper: shared.paper,
            background: shared.background,
            page_flip: shared.page_flip,
            page: shared.page,
            scroll: shared.scroll,
            generation: shared.generation,
            benchmark: shared.benchmark,
        }
    }
}

/// Everything the render thread owns; never sent across threads.
struct RenderState {
    gpu: Option<Gpu>,
    font: Option<Font>,
    layout: Option<Layout>,
    layout_generation: u64,
    layout_size: (u32, u32),
    cache: SceneCache,
}

struct Gpu {
    surface: wgpu::Surface<'static>,
    renderer: Renderer,
    config: wgpu::SurfaceConfiguration,
    epoch: u64,
}

impl RenderState {
    fn new() -> Self {
        let font = std::fs::read(FONT_PATH)
            .map_err(|e| format!("read {FONT_PATH}: {e}"))
            .inspect_err(|e| error!("font: {e}"))
            .ok()
            .map(|data| Font::new(data, 0));
        Self {
            gpu: None,
            font,
            layout: None,
            layout_generation: 0,
            layout_size: (0, 0),
            cache: SceneCache::default(),
        }
    }

    fn ensure_layout(&mut self, snap: &Snapshot) {
        if self.font.is_none() || snap.width == 0 || snap.height == 0 {
            self.layout = None;
            return;
        }
        let size_changed = self.layout_size != (snap.width, snap.height);
        let text_changed = self.layout_generation != snap.generation;
        if !size_changed && !text_changed && self.layout.is_some() {
            return;
        }
        if text_changed {
            self.cache = SceneCache::default();
        }
        let pitch = snap.font_size * snap.line_height;
        let width_f = snap.width as f32;
        let columns = ((width_f / pitch).floor() as usize).max(1);
        let params = LayoutParams {
            em: snap.font_size,
            line_height: snap.line_height,
            column_height: snap.height as f32,
            // Scroll mode lays every column out on one wide page and shifts
            // it by `scroll`; page mode packs one screen per page.
            columns_per_page: if snap.page_flip { columns } else { 4096 },
            ruby_scale: 0.5,
        };
        let layout = layout_vertical(&parse_inline(&snap.text), &params);
        self.layout = Some(layout);
        self.layout_generation = snap.generation;
        self.layout_size = (snap.width, snap.height);
    }

    fn ensure_gpu(&mut self, snap: &Snapshot) {
        if snap.width == 0 || snap.height == 0 {
            return;
        }
        if self.gpu.as_ref().is_some_and(|gpu| gpu.epoch == snap.epoch) {
            return;
        }
        self.gpu = None;
        let Some(window) = snap.window.clone() else {
            return;
        };
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let surface = match instance.create_surface(WindowTarget { window }) {
            Ok(surface) => surface,
            Err(e) => {
                error!("create surface: {e}");
                return;
            }
        };
        let adapter = block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::LowPower,
            force_fallback_adapter: false,
            compatible_surface: Some(&surface),
            ..Default::default()
        }))
        .or_else(|_| {
            block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::LowPower,
                force_fallback_adapter: true,
                compatible_surface: Some(&surface),
                ..Default::default()
            }))
        });
        let adapter = match adapter {
            Ok(adapter) => adapter,
            Err(e) => {
                error!("no wgpu adapter: {e}");
                return;
            }
        };
        let adapter_info = format!("{:?}", adapter.get_info());
        info!("adapter: {adapter_info}");
        let device_queue = block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("tategaki"),
            required_features: wgpu::Features::empty(),
            required_limits: wgpu::Limits::downlevel_defaults().using_resolution(adapter.limits()),
            ..Default::default()
        }));
        let (device, queue) = match device_queue {
            Ok(pair) => pair,
            Err(e) => {
                error!("no wgpu device: {e}");
                return;
            }
        };
        let Some(mut config) = surface.get_default_config(&adapter, snap.width, snap.height) else {
            error!("surface has no default config");
            return;
        };
        let capabilities = surface.get_capabilities(&adapter);
        if let Some(srgb) = capabilities.formats.iter().copied().find(|f| {
            matches!(
                f,
                wgpu::TextureFormat::Rgba8UnormSrgb | wgpu::TextureFormat::Bgra8UnormSrgb
            )
        }) {
            config.format = srgb;
        }
        surface.configure(&device, &config);
        let renderer = Renderer::from_device(device, queue, config.format, adapter_info);
        info!(
            "surface {}x{} {:?}",
            config.width, config.height, config.format
        );
        self.gpu = Some(Gpu {
            surface,
            renderer,
            config,
            epoch: snap.epoch,
        });
    }

    fn render(&mut self, snap: &Snapshot, shared: &Arc<(Mutex<Shared>, Condvar)>) -> bool {
        let t_start = std::time::Instant::now();
        if snap.window.is_none() {
            self.gpu = None;
            return false;
        }
        self.ensure_gpu(snap);
        self.ensure_layout(snap);
        let Some(font) = self.font.as_ref() else {
            return false;
        };
        let Some(layout) = self.layout.as_ref() else {
            return false;
        };
        let Some(gpu) = &mut self.gpu else {
            return false;
        };
        if gpu.config.width != snap.width || gpu.config.height != snap.height {
            gpu.config.width = snap.width;
            gpu.config.height = snap.height;
            gpu.surface.configure(gpu.renderer.device(), &gpu.config);
        }
        let page = snap.page.min(layout.pages.len().saturating_sub(1));
        let width_f = snap.width as f32;
        let max_scroll = (layout.width - width_f).max(0.0);
        let scroll = snap.scroll.clamp(0.0, max_scroll);
        {
            let (lock, _) = &**shared;
            let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
            guard.page = page;
            guard.scroll = scroll;
        }
        let base = (width_f - layout.width).floor();
        // Scrolling forward moves the strip right, revealing later columns.
        let x_offset = if snap.page_flip { base } else { base + scroll };
        let t_scene_start = std::time::Instant::now();
        let scene: Scene = match self.cache.build_page(
            font,
            layout,
            page,
            snap.width,
            snap.height,
            x_offset,
            snap.ink,
            snap.paper,
            snap.background,
        ) {
            Ok(scene) => scene,
            Err(e) => {
                error!("scene: {e}");
                return false;
            }
        };
        let t_scene = t_scene_start.elapsed();
        use wgpu::CurrentSurfaceTexture as Acquired;
        let frame = match gpu.surface.get_current_texture() {
            Acquired::Success(frame) | Acquired::Suboptimal(frame) => frame,
            Acquired::Timeout => {
                return true;
            }
            Acquired::Occluded => {
                return false;
            }
            Acquired::Outdated | Acquired::Lost => {
                gpu.surface.configure(gpu.renderer.device(), &gpu.config);
                return true;
            }
            other => {
                error!("acquire frame failed: {other:?}");
                return false;
            }
        };
        let t_draw_start = std::time::Instant::now();
        let view = frame
            .texture
            .create_view(&wgpu::TextureViewDescriptor::default());
        gpu.renderer.render_to_view(&view, &scene);
        let t_draw = t_draw_start.elapsed();
        let t_present_start = std::time::Instant::now();
        gpu.renderer.queue().present(frame);
        let t_present = t_present_start.elapsed();
        if snap.benchmark {
            info!(
                "bench frame total_ms={:.2} scene_ms={:.2} draw_ms={:.2} present_ms={:.2}",
                t_start.elapsed().as_secs_f64() * 1000.0,
                t_scene.as_secs_f64() * 1000.0,
                t_draw.as_secs_f64() * 1000.0,
                t_present.as_secs_f64() * 1000.0
            );
        }
        false
    }
}

fn render_loop(shared: Arc<(Mutex<Shared>, Condvar)>) {
    let (lock, condvar) = &*shared;
    let mut state = RenderState::new();
    loop {
        let snapshot = {
            let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
            while !guard.exit && !guard.dirty {
                guard = condvar.wait(guard).unwrap_or_else(|e| e.into_inner());
            }
            if guard.exit {
                break;
            }
            guard.dirty = false;
            let snapshot = Snapshot::take(&guard);
            snapshot
        };
        let mut retry = false;
        if snapshot.window.is_none() {
            state.gpu = None;
        } else {
            // Skip a frame if the surface was torn down while we waited.
            let current_epoch = {
                let guard = lock.lock().unwrap_or_else(|e| e.into_inner());
                guard.epoch
            };
            if current_epoch == snapshot.epoch {
                retry = state.render(&snapshot, &shared);
            }
        }
        {
            let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
            if guard.epoch == snapshot.epoch {
                guard.rendered_epoch = snapshot.epoch;
            }
            if retry {
                guard.dirty = true;
            }
            condvar.notify_all();
        }
        if retry {
            std::thread::sleep(std::time::Duration::from_millis(4));
        }
    }
    state.gpu = None;
}

fn argb(value: jint) -> [f32; 4] {
    #[allow(clippy::cast_precision_loss)]
    let channel = |shift: u32| {
        let srgb = ((value as u32 >> shift) & 0xFF) as f32 / 255.0;
        if srgb <= 0.040_45 {
            srgb / 12.92
        } else {
            ((srgb + 0.055) / 1.055).powf(2.4)
        }
    };
    [channel(16), channel(8), channel(0), channel(24)]
}

fn jstring(env: &mut JNIEnv, value: &JString) -> String {
    env.get_string(value).map(String::from).unwrap_or_default()
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeCreate(
    _env: JNIEnv,
    _this: JObject,
) -> jlong {
    android_logger::init_once(
        android_logger::Config::default()
            .with_tag("tategaki")
            .with_max_level(log::LevelFilter::Info),
    );
    info!("nativeCreate");
    let shared: Arc<(Mutex<Shared>, Condvar)> =
        Arc::new((Mutex::new(Shared::default()), Condvar::new()));
    let thread_shared = Arc::clone(&shared);
    let thread = std::thread::Builder::new()
        .name("tategaki-render".to_string())
        .spawn(move || render_loop(thread_shared))
        .ok();
    Box::into_raw(Box::new(View { shared, thread })) as jlong
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeDestroy(
    _env: JNIEnv,
    _this: JObject,
    handle: jlong,
) {
    if handle == 0 {
        return;
    }
    let view = unsafe { Box::from_raw(handle as *mut View) };
    {
        let (lock, condvar) = &*view.shared;
        let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
        guard.exit = true;
        condvar.notify_all();
    }
    if let Some(thread) = view.thread {
        let _ = thread.join();
    }
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeSetText(
    mut env: JNIEnv,
    _this: JObject,
    handle: jlong,
    text: JString,
    font_size: jfloat,
    line_height: jfloat,
    ink: jint,
    paper: jint,
    background: jint,
    page_flip: jboolean,
    benchmark: jboolean,
) {
    if handle == 0 {
        return;
    }
    let view = unsafe { &*(handle as *const View) };
    let text = jstring(&mut env, &text);
    {
        let (lock, condvar) = &*view.shared;
        let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
        guard.text = text;
        guard.font_size = font_size;
        guard.line_height = line_height;
        guard.ink = argb(ink);
        guard.paper = argb(paper);
        guard.background = argb(background);
        guard.page_flip = page_flip != 0;
        guard.benchmark = benchmark != 0;
        guard.page = 0;
        guard.scroll = 0.0;
        guard.generation += 1;
        guard.dirty = true;
        condvar.notify_all();
    }
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeSetSurface(
    env: JNIEnv,
    _this: JObject,
    handle: jlong,
    surface: JObject,
    width: jint,
    height: jint,
) {
    if handle == 0 {
        return;
    }
    let view = unsafe { &*(handle as *const View) };
    let raw_env = env.get_native_interface();
    let window =
        unsafe { ndk::native_window::NativeWindow::from_surface(raw_env, surface.as_raw()) };
    let (lock, condvar) = &*view.shared;
    let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    guard.window = window;
    guard.epoch += 1;
    guard.width = u32::try_from(width).unwrap_or(0);
    guard.height = u32::try_from(height).unwrap_or(0);
    guard.dirty = true;
    condvar.notify_all();
    info!("surface {}x{}", guard.width, guard.height);
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeResize(
    _env: JNIEnv,
    _this: JObject,
    handle: jlong,
    width: jint,
    height: jint,
) {
    if handle == 0 {
        return;
    }
    let width = u32::try_from(width).unwrap_or(0);
    let height = u32::try_from(height).unwrap_or(0);
    if width == 0 || height == 0 {
        return;
    }
    let view = unsafe { &*(handle as *const View) };
    let (lock, condvar) = &*view.shared;
    let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    if guard.width == width && guard.height == height {
        return;
    }
    guard.width = width;
    guard.height = height;
    guard.dirty = true;
    condvar.notify_all();
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeClearSurface(
    _env: JNIEnv,
    _this: JObject,
    handle: jlong,
) {
    if handle == 0 {
        return;
    }
    let view = unsafe { &*(handle as *const View) };
    let (lock, condvar) = &*view.shared;
    let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    guard.window = None;
    guard.epoch += 1;
    guard.dirty = true;
    condvar.notify_all();
    let target = guard.epoch;
    while guard.rendered_epoch < target {
        guard = condvar.wait(guard).unwrap_or_else(|e| e.into_inner());
    }
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativePage(
    _env: JNIEnv,
    _this: JObject,
    handle: jlong,
    delta: jint,
) -> jboolean {
    if handle == 0 {
        return 0;
    }
    let view = unsafe { &*(handle as *const View) };
    let (lock, condvar) = &*view.shared;
    let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    if delta < 0 {
        guard.page = guard
            .page
            .saturating_sub(usize::try_from(delta.unsigned_abs()).unwrap_or(0));
    } else {
        guard.page = guard
            .page
            .saturating_add(usize::try_from(delta).unwrap_or(0));
    }
    guard.dirty = true;
    condvar.notify_all();
    jboolean::from(true)
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeScroll(
    _env: JNIEnv,
    _this: JObject,
    handle: jlong,
    dx: jfloat,
) -> jboolean {
    if handle == 0 {
        return 0;
    }
    let view = unsafe { &*(handle as *const View) };
    let (lock, condvar) = &*view.shared;
    let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    guard.scroll += dx;
    guard.dirty = true;
    condvar.notify_all();
    jboolean::from(true)
}
