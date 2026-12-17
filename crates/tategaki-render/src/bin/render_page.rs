//! Renders one vertical page with ruby to a PNG.
//!
//! Usage: `render_page <out.png> [text]`
//!
//! The binary is the std host: it loads the font file and writes the encoded
//! PNG. Everything else lives in the `no_std` library.

use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{LayoutParams, layout_vertical};
use tategaki_render::gpu::Renderer;
use tategaki_render::png::encode_png;
use tategaki_render::scene::build_scene;

#[path = "../host_font.rs"]
mod host_font;

const SAMPLE: &str = "吾輩は｜猫《ねこ》である。名前はまだ無い。\
どこで生れたかとんと見当がつかぬ。\
何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。";

fn main() {
    let mut args = std::env::args().skip(1);
    let out = args.next().unwrap_or_else(|| "page.png".to_string());
    let text = args.next().unwrap_or_else(|| SAMPLE.to_string());

    let font =
        host_font::system_japanese().expect("set TATEGAKI_FONT or install Noto Serif CJK JP");
    let params = LayoutParams {
        em: 32.0,
        line_height: 1.8,
        column_height: 560.0,
        columns_per_page: 6,
        ruby_scale: 0.5,
    };
    let layout = layout_vertical(&parse_inline(&text), &params);
    let scene = build_scene(
        &font,
        &layout,
        [0.08, 0.08, 0.09, 1.0],
        [1.0, 0.99, 0.96, 1.0],
        [0.86, 0.84, 0.80, 1.0],
    )
    .expect("scene");
    let mut renderer = Renderer::new().expect("wgpu adapter");
    let pixels = renderer.render(&scene).expect("render");
    let png = encode_png(scene.width, scene.height, &pixels).expect("encode png");
    std::fs::write(&out, png).expect("write png");
    println!(
        "{} {}x{}: {} glyphs, {} rects -> {}",
        renderer.adapter_info(),
        scene.width,
        scene.height,
        scene.glyphs.len(),
        scene.rects.len(),
        out
    );
}
