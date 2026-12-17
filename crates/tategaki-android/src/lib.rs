//! JNI bridge for Novelty's `TategakiView` (a `SurfaceView` in the Flutter
//! Android app). Renders the episode markup through the wgpu renderer.

#![cfg(target_os = "android")]

use core::future::Future;
use core::pin::pin;
use core::task::{Context, Poll, Waker};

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

struct Gpu {
    surface: wgpu::Surface<'static>,
    renderer: Renderer,
    config: wgpu::SurfaceConfiguration,
}

#[derive(Default)]
struct View {
    window: Option<ndk::native_window::NativeWindow>,
    gpu: Option<Gpu>,
    font: Option<Font>,
    text: String,
    font_size: f32,
    line_height: f32,
    ink: [f32; 4],
    paper: [f32; 4],
    background: [f32; 4],
    width: u32,
    height: u32,
    page_flip: bool,
    layout: Option<Layout>,
    page: usize,
    scroll: f32,
    cache: SceneCache,
}

impl View {
    fn new() -> Self {
        let font = std::fs::read(FONT_PATH)
            .map_err(|e| format!("read {FONT_PATH}: {e}"))
            .inspect_err(|e| error!("font: {e}"))
            .ok()
            .map(|data| Font::new(data, 0));
        Self {
            font,
            font_size: 36.0,
            line_height: 1.8,
            ink: [0.0, 0.0, 0.0, 1.0],
            paper: [1.0, 0.99, 0.96, 1.0],
            background: [0.86, 0.84, 0.80, 1.0],
            ..Self::default()
        }
    }

    fn ensure_gpu(&mut self) {
        if self.gpu.is_some() || self.width == 0 || self.height == 0 {
            return;
        }
        let Some(window) = self.window.clone() else {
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
        let Some(mut config) = surface.get_default_config(&adapter, self.width, self.height) else {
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
        });
    }

    fn rebuild_layout(&mut self) {
        let Some(font) = self.font.as_ref() else {
            self.layout = None;
            return;
        };
        let _ = font;
        let pitch = self.font_size * self.line_height;
        let width_f = self.width as f32;
        let columns = ((width_f / pitch).floor() as usize).max(1);
        let params = LayoutParams {
            em: self.font_size,
            line_height: self.line_height,
            column_height: self.height as f32,
            // Scroll mode lays every column out on one wide page and shifts
            // it by `scroll`; page mode packs one screen per page.
            columns_per_page: if self.page_flip { columns } else { 4096 },
            ruby_scale: 0.5,
        };
        let layout = layout_vertical(&parse_inline(&self.text), &params);
        let max_page = layout.pages.len().saturating_sub(1);
        self.page = self.page.min(max_page);
        let max_scroll = (layout.width - width_f).max(0.0);
        self.scroll = self.scroll.clamp(0.0, max_scroll);
        self.layout = Some(layout);
    }

    fn build_scene(&mut self) -> Option<Scene> {
        let font = self.font.as_ref()?;
        let layout = self.layout.as_ref()?;
        let width_f = self.width as f32;
        let height_f = self.height as f32;
        let base = (width_f - layout.width).floor();
        // Scrolling forward moves the strip right, revealing later columns.
        let x_offset = if self.page_flip {
            base
        } else {
            base + self.scroll
        };
        match self.cache.build_page(
            font,
            layout,
            self.page,
            self.width,
            self.height,
            x_offset,
            self.ink,
            self.paper,
            self.background,
        ) {
            Ok(scene) => Some(scene),
            Err(e) => {
                let _ = height_f;
                error!("scene: {e}");
                None
            }
        }
    }

    fn draw(&mut self) {
        self.ensure_gpu();
        if self.layout.is_none() {
            self.rebuild_layout();
        }
        let Some(scene) = self.build_scene() else {
            return;
        };
        let Some(gpu) = &mut self.gpu else {
            return;
        };
        use wgpu::CurrentSurfaceTexture as Acquired;
        let frame = match gpu.surface.get_current_texture() {
            Acquired::Success(frame) | Acquired::Suboptimal(frame) => frame,
            Acquired::Timeout | Acquired::Occluded => return,
            Acquired::Outdated | Acquired::Lost => {
                gpu.surface.configure(gpu.renderer.device(), &gpu.config);
                return;
            }
            other => {
                error!("acquire frame failed: {other:?}");
                return;
            }
        };
        let view = frame
            .texture
            .create_view(&wgpu::TextureViewDescriptor::default());
        gpu.renderer.render_to_view(&view, &scene);
        gpu.renderer.queue().present(frame);
    }

    fn page_by(&mut self, delta: i32) -> bool {
        let Some(layout) = &self.layout else {
            return false;
        };
        let count = layout.pages.len();
        if count == 0 {
            return false;
        }
        let next = (self.page as i64 + i64::from(delta)).clamp(0, count as i64 - 1);
        let changed = next as usize != self.page;
        self.page = next as usize;
        if changed {
            self.draw();
        }
        changed
    }

    fn scroll_by(&mut self, dx: f32) -> bool {
        let Some(layout) = &self.layout else {
            return false;
        };
        let max_scroll = (layout.width - self.width as f32).max(0.0);
        let next = (self.scroll + dx).clamp(0.0, max_scroll);
        let changed = (next - self.scroll).abs() > 0.5;
        self.scroll = next;
        if changed {
            self.draw();
        }
        changed
    }
}

fn srgb_to_linear(c: f32) -> f32 {
    if c <= 0.040_45 {
        c / 12.92
    } else {
        ((c + 0.055) / 1.055).powf(2.4)
    }
}

fn argb(value: jint) -> [f32; 4] {
    #[allow(clippy::cast_precision_loss)]
    let channel = |shift: u32| {
        let srgb = ((value as u32 >> shift) & 0xFF) as f32 / 255.0;
        srgb_to_linear(srgb)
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
    Box::into_raw(Box::new(View::new())) as jlong
}

#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_moe_l4ph_novelty_TategakiView_nativeDestroy(
    _env: JNIEnv,
    _this: JObject,
    handle: jlong,
) {
    if handle != 0 {
        let _ = unsafe { Box::from_raw(handle as *mut View) };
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
) {
    if handle == 0 {
        return;
    }
    let state = unsafe { &mut *(handle as *mut View) };
    state.text = jstring(&mut env, &text);
    state.font_size = font_size;
    state.line_height = line_height;
    state.ink = argb(ink);
    state.paper = argb(paper);
    state.background = argb(background);
    state.page_flip = page_flip != 0;
    state.cache = SceneCache::default();
    state.layout = None;
    state.page = 0;
    state.scroll = 0.0;
    state.draw();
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
    let state = unsafe { &mut *(handle as *mut View) };
    let raw_env = env.get_native_interface();
    let window =
        unsafe { ndk::native_window::NativeWindow::from_surface(raw_env, surface.as_raw()) };
    state.window = window;
    state.width = u32::try_from(width).unwrap_or(0);
    state.height = u32::try_from(height).unwrap_or(0);
    state.layout = None;
    state.draw();
    info!("surface set {}x{}", state.width, state.height);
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
    let state = unsafe { &mut *(handle as *mut View) };
    let width = u32::try_from(width).unwrap_or(0);
    let height = u32::try_from(height).unwrap_or(0);
    if width == 0 || height == 0 {
        return;
    }
    if state.width != width || state.height != height {
        state.layout = None;
    }
    state.width = width;
    state.height = height;
    if let Some(gpu) = &mut state.gpu {
        gpu.config.width = width;
        gpu.config.height = height;
        gpu.surface.configure(gpu.renderer.device(), &gpu.config);
    }
    state.draw();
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
    let state = unsafe { &mut *(handle as *mut View) };
    state.gpu = None;
    state.window = None;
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
    let state = unsafe { &mut *(handle as *mut View) };
    jboolean::from(state.page_by(delta))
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
    let state = unsafe { &mut *(handle as *mut View) };
    jboolean::from(state.scroll_by(dx))
}
