//! Scene + GPU benchmark: cached scene building and offscreen wgpu frame.
//!
//! Run with `mise run bench`. Uses `TATEGAKI_FONT` or `fc-match` for a
//! Japanese font; the GPU part is skipped when no wgpu adapter is available.

use std::time::{Duration, Instant};

use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{LayoutParams, layout_vertical};
use tategaki_render::font::Font;
use tategaki_render::gpu::Renderer;
use tategaki_render::scene::SceneCache;

const BASE: &str = "吾輩は｜猫《ねこ》である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。\
何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。\n";
const CHARS: usize = 14_000;
const WIDTH: u32 = 924;
const HEIGHT: u32 = 2316;

#[allow(clippy::cast_precision_loss)] // Report-only conversion of a small duration.
fn ms(d: Duration) -> f64 {
    d.as_secs_f64() * 1000.0
}

fn median(values: &mut [Duration]) -> Duration {
    values.sort();
    values[values.len() / 2]
}

#[allow(clippy::literal_string_with_formatting_args)] // fc-match format string.
fn load_font() -> Option<Font> {
    if let Ok(value) = std::env::var("TATEGAKI_FONT") {
        let (path, index) = match value.rsplit_once(':') {
            Some((p, i)) => (p.to_string(), i.parse().ok()?),
            None => (value, 0),
        };
        return Some(Font::new(std::fs::read(path).ok()?, index));
    }
    let out = std::process::Command::new("fc-match")
        .args(["-f", "%{file}\n%{index}", "Noto Serif CJK JP"])
        .output()
        .ok()?;
    let stdout = String::from_utf8(out.stdout).ok()?;
    let mut lines = stdout.lines();
    let path = lines.next()?;
    let index = lines.next().and_then(|i| i.parse().ok()).unwrap_or(0);
    Some(Font::new(std::fs::read(path).ok()?, index))
}

#[allow(clippy::cast_precision_loss)] // Canvas geometry fits f32.
fn main() {
    let Some(font) = load_font() else {
        eprintln!("scene: skipped (no Japanese font; set TATEGAKI_FONT)");
        return;
    };
    let mut text = String::new();
    while text.chars().count() < CHARS {
        text.push_str(BASE);
    }
    let params = LayoutParams {
        em: 57.75,
        line_height: 1.3,
        column_height: HEIGHT as f32,
        columns_per_page: 4096,
        ruby_scale: 0.5,
    };
    let layout = layout_vertical(&parse_inline(&text), &params);
    let x_offset = WIDTH as f32 - layout.width;
    let ink = [0.05, 0.05, 0.05, 1.0];
    let paper = [1.0, 1.0, 1.0, 1.0];
    let background = [0.9, 0.9, 0.9, 1.0];

    let mut cache = SceneCache::default();
    let cold = Instant::now();
    let mut scene = cache
        .build_page(
            &font, &layout, 0, WIDTH, HEIGHT, x_offset, ink, paper, background,
        )
        .expect("cold scene");
    let cold_ms = ms(cold.elapsed());
    let glyphs = scene.glyphs.len();

    let mut warm = Vec::with_capacity(30);
    for _ in 0..30 {
        let start = Instant::now();
        scene = cache
            .build_page(
                &font, &layout, 0, WIDTH, HEIGHT, x_offset, ink, paper, background,
            )
            .expect("warm scene");
        std::hint::black_box(&scene);
        warm.push(start.elapsed());
    }
    println!(
        "scene: chars={} glyphs={} cold={cold_ms:.2}ms warm_median={:.2}ms",
        text.chars().count(),
        glyphs,
        ms(median(&mut warm[..]))
    );

    let mut renderer = match Renderer::new() {
        Ok(renderer) => renderer,
        Err(e) => {
            println!("gpu: skipped ({e})");
            return;
        }
    };
    // Warm up the device/shader compilation.
    let _ = renderer.render(&scene);
    let mut frames = Vec::with_capacity(15);
    for _ in 0..15 {
        let start = Instant::now();
        let pixels = renderer.render(&scene).expect("offscreen render");
        std::hint::black_box(&pixels);
        frames.push(start.elapsed());
    }
    println!(
        "gpu: offscreen {WIDTH}x{HEIGHT} (with readback) median={:.2}ms adapter={}",
        ms(median(&mut frames[..])),
        renderer.adapter_info().split(',').next().unwrap_or("")
    );
}
