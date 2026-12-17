//! Android host: a `NativeActivity` that draws one vertical text page through
//! the wgpu renderer. This is the only crate in the workspace that needs the
//! standard library and platform handles.

use core::future::Future;
use core::pin::pin;
use core::task::{Context, Poll, Waker};
use android_activity::{AndroidApp, MainEvent, PollEvent};
use log::{error, info};
use raw_window_handle::{
    DisplayHandle, HandleError, HasDisplayHandle, HasWindowHandle, WindowHandle,
};
use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{LayoutParams, layout_vertical};
use tategaki_render::font::Font;
use tategaki_render::gpu::Renderer;
use tategaki_render::scene::{Scene, build_scene};

const FONT_PATH: &str = "/system/fonts/NotoSerifCJK-Regular.ttc";
const SAMPLE: &str = "吾輩は｜猫《ねこ》である。名前はまだ無い。\
どこで生れたかとんと見当がつかぬ。\
何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。\
吾輩はここで始めて人間というものを見た。しかもあとで聞くとそれは書生という\
人間中で一番獰悪な種族であったそうだ。この書生というのは時々我々を捕えて煮て食うという話である。\
しかしその当時は何という考もなかったから別段恐しいとも思わなかった。\
ただ彼の掌に載せられてスーと持ち上げられた時何だかフワフワした感じがあったばかりである。";

const INK: [f32; 4] = [0.08, 0.08, 0.09, 1.0];
const PAPER: [f32; 4] = [1.0, 0.99, 0.96, 1.0];
const BACKGROUND: [f32; 4] = [0.86, 0.84, 0.80, 1.0];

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

fn load_font() -> Result<Font, String> {
    let data = std::fs::read(FONT_PATH).map_err(|e| format!("read {FONT_PATH}: {e}"))?;
    Ok(Font::new(data, 0))
}

fn build_page(font: &Font, width: u32, height: u32) -> Result<Scene, String> {
    // Aim for ~96px column pitch, then solve the em so the layout width is
    // exactly the window width (no surface stretch).
    let width_f = width as f32;
    let height_f = height as f32;
    let line_height = 1.8_f32;
    let columns = (width_f / 96.0).round().max(1.0) as usize;
    let columns_f = columns as f32;
    let em = width_f / (columns_f * line_height);
    let params = LayoutParams {
        em,
        line_height,
        column_height: height_f,
        columns_per_page: columns,
        ruby_scale: 0.5,
    };
    let layout = layout_vertical(&parse_inline(SAMPLE), &params);
    build_scene(font, &layout, INK, PAPER, BACKGROUND)
}

struct App {
    surface: wgpu::Surface<'static>,
    renderer: Renderer,
    config: wgpu::SurfaceConfiguration,
    font: Font,
    scene: Scene,
}

impl App {
    fn new(app: &AndroidApp) -> Result<Self, String> {
        let window = app.native_window().ok_or("no native window")?;
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let surface = instance
            .create_surface(WindowTarget { window })
            .map_err(|e| format!("create surface: {e}"))?;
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
        })
        .map_err(|e| format!("no wgpu adapter: {e}"))?;
        let adapter_info = format!("{:?}", adapter.get_info());
        info!("adapter: {adapter_info}");
        let (device, queue) = block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("tategaki"),
            required_features: wgpu::Features::empty(),
            required_limits: wgpu::Limits::downlevel_defaults().using_resolution(adapter.limits()),
            ..Default::default()
        }))
        .map_err(|e| format!("no wgpu device: {e}"))?;

        let rect = app.content_rect();
        let width = u32::try_from(rect.right - rect.left).unwrap_or(1).max(1);
        let height = u32::try_from(rect.bottom - rect.top).unwrap_or(1).max(1);
        let mut config = surface
            .get_default_config(&adapter, width, height)
            .ok_or("surface has no default config")?;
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
        let font = load_font()?;
        let scene = build_page(&font, width, height)?;
        info!("surface {width}x{height} {:?}, {} glyphs", config.format, scene.glyphs.len());
        Ok(Self {
            surface,
            renderer,
            config,
            font,
            scene,
        })
    }

    fn resize(&mut self, app: &AndroidApp) {
        let rect = app.content_rect();
        let width = u32::try_from(rect.right - rect.left).unwrap_or(1).max(1);
        let height = u32::try_from(rect.bottom - rect.top).unwrap_or(1).max(1);
        if width == self.config.width && height == self.config.height {
            return;
        }
        self.config.width = width;
        self.config.height = height;
        self.surface
            .configure(self.renderer.device(), &self.config);
        match build_page(&self.font, width, height) {
            Ok(scene) => self.scene = scene,
            Err(e) => error!("resize scene: {e}"),
        }
    }

    fn draw(&mut self, app: &AndroidApp) {
        use wgpu::CurrentSurfaceTexture as Acquired;
        let frame = match self.surface.get_current_texture() {
            Acquired::Success(frame) | Acquired::Suboptimal(frame) => frame,
            Acquired::Timeout | Acquired::Occluded => return,
            Acquired::Outdated | Acquired::Lost => {
                self.resize(app);
                self.surface
                    .configure(self.renderer.device(), &self.config);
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
        self.renderer.render_to_view(&view, &self.scene);
        self.renderer.queue().present(frame);
    }
}

/// Entry point called by `android-activity`'s `ANativeActivity_onCreate`.
// The export attribute requires `unsafe(...)`, which the workspace forbids by
// default; this is the only allowed occurrence in the host crate.
#[allow(unsafe_code)]
#[unsafe(no_mangle)]
fn android_main(app: AndroidApp) {
    android_logger::init_once(
        android_logger::Config::default()
            .with_tag("tategaki")
            .with_max_level(log::LevelFilter::Info),
    );
    info!("android_main start");
    let mut state: Option<App> = None;
    let mut destroy = false;
    while !destroy {
        app.poll_events(None, |event| {
            let PollEvent::Main(event) = event else {
                return;
            };
            match event {
                MainEvent::InitWindow { .. } => {
                    if state.is_none() {
                        match App::new(&app) {
                            Ok(created) => state = Some(created),
                            Err(e) => error!("init: {e}"),
                        }
                    }
                }
                MainEvent::RedrawNeeded { .. } => {
                    if let Some(app_state) = &mut state {
                        app_state.draw(&app);
                    }
                }
                MainEvent::WindowResized { .. } | MainEvent::ContentRectChanged { .. } => {
                    if let Some(app_state) = &mut state {
                        app_state.resize(&app);
                        app_state.draw(&app);
                    }
                }
                MainEvent::TerminateWindow { .. } => {
                    state = None;
                }
                MainEvent::Destroy => {
                    destroy = true;
                }
                _ => {}
            }
        });
    }
}
