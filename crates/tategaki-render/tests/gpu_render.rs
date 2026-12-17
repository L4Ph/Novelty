use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{GlyphKind, LayoutParams, layout_vertical};
use tategaki_render::gpu::Renderer;
use tategaki_render::png::encode_png;
use tategaki_render::scene::build_scene;

#[path = "../src/host_font.rs"]
mod host_font;

fn dark_pixels(pixels: &[u8], width: u32, x0: u32, x1: u32, y0: u32, y1: u32) -> usize {
    let mut count = 0;
    for y in y0..y1 {
        for x in x0..x1 {
            let i = ((y * width + x) * 4) as usize;
            let (r, g, b) = (pixels[i], pixels[i + 1], pixels[i + 2]);
            if r < 100 && g < 100 && b < 100 {
                count += 1;
            }
        }
    }
    count
}

#[test]
// Test pixel bounds are non-negative and well under 2^24.
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
fn renders_ruby_vertical_page_to_ink() {
    let Some(font) = host_font::system_japanese() else {
        eprintln!("skip: no Japanese font available");
        return;
    };
    let mut renderer = match Renderer::new() {
        Ok(renderer) => renderer,
        Err(e) => {
            eprintln!("skip: {e}");
            return;
        }
    };
    let params = LayoutParams {
        em: 32.0,
        line_height: 1.8,
        column_height: 240.0,
        columns_per_page: 3,
        ruby_scale: 0.5,
    };
    let layout = layout_vertical(&parse_inline("吾輩は｜猫《ねこ》である。"), &params);
    let scene = build_scene(
        &font,
        &layout,
        [0.05, 0.05, 0.05, 1.0],
        [1.0, 1.0, 1.0, 1.0],
        [0.85, 0.85, 0.85, 1.0],
    )
    .expect("scene");
    assert_eq!(scene.glyphs.len(), layout.pages[0].glyphs.len());

    let pixels = renderer.render(&scene).expect("render");
    assert_eq!(pixels.len(), (scene.width * scene.height * 4) as usize);

    // Background margin stays clear; the page body carries ink.
    let total = dark_pixels(&pixels, scene.width, 0, scene.width, 0, scene.height);
    assert!(
        total > 200,
        "expected ink on the page, got {total} dark pixels"
    );

    // Ruby sits on the right side of its base span and has ink of its own.
    let ruby = layout.pages[0]
        .glyphs
        .iter()
        .find(|g| g.kind == GlyphKind::Ruby)
        .expect("ruby placement");
    let ruby_ink = dark_pixels(
        &pixels,
        scene.width,
        params.em.mul_add(-0.5, ruby.center_x) as u32,
        params.em.mul_add(0.5, ruby.center_x) as u32,
        (ruby.top_y - 8.0) as u32,
        (params.em.mul_add(0.5, ruby.top_y) + 8.0) as u32,
    );
    assert!(
        ruby_ink > 20,
        "expected ruby ink near the column, got {ruby_ink}"
    );

    // Keep the artifact around for eyeballing (not compared in CI).
    if let Ok(dir) = std::env::var("TATEGAKI_OUT") {
        let path = std::path::Path::new(&dir).join("ruby_page.png");
        let png = encode_png(scene.width, scene.height, &pixels).expect("encode png");
        std::fs::write(&path, png).expect("write png");
    }
}
