use std::path::PathBuf;

use tategaki_core::{layout_vertical, parse_inline, Inline, LayoutConfig};
use tategaki_render::{find_font_face, render_commands_with_face, write_png};

fn main() {
    let output = std::env::args().nth(1).unwrap_or_else(|| {
        eprintln!("usage: render_page <out.png>");
        std::process::exit(2);
    });

    let (font_path, face_index) = match std::env::var("TATEGAKI_FONT") {
        Ok(path) => (PathBuf::from(path), 0),
        Err(_) => match find_font_face() {
            Some(found) => (found.path, found.face_index),
            None => {
                eprintln!(
                    "error: Noto Serif CJK JP not found. Install it or set TATEGAKI_FONT=/path/to/font."
                );
                std::process::exit(1);
            }
        },
    };

    let elements: Vec<Inline> = parse_inline(
        "吾輩は｜猫《ねこ》である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。\
         何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。\
         『吾輩は猫である』——夏目漱石。｜魔術帝《まじゅつてい》直属。",
    );
    let config = LayoutConfig {
        page_width: 600.0,
        page_height: 800.0,
        margin: 40.0,
        font_size: 28.0,
        column_gap: 16.0,
    };
    let layout = layout_vertical(&elements, &config);
    let page = &layout.pages[0];

    let rendered = render_commands_with_face(
        &page.commands,
        config.page_width as u32,
        config.page_height as u32,
        &font_path,
        face_index,
    )
    .and_then(|rendered| {
        write_png(
            std::path::Path::new(&output),
            rendered.width,
            rendered.height,
            &rendered.rgba,
        )
        .map(|_| rendered)
    });
    match rendered {
        Ok(rendered) => {
            println!(
                "rendered {}x{} -> {} ({} glyph quads, {} rect quads)",
                rendered.width,
                rendered.height,
                output,
                rendered.plan_glyphs,
                rendered.plan_rects
            );
        }
        Err(error) => {
            eprintln!("error: {error}");
            std::process::exit(1);
        }
    }
}
