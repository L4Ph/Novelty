//! Page layout for the reader: vertical via `tategaki-core`, horizontal here.

use serde_json::{Value, json};
use tategaki_core::inline::{Inline, parse_inline};
use tategaki_core::layout::{GlyphKind, LayoutParams, layout_vertical};

fn strip_ruby(inlines: &[Inline], ruby_enabled: bool) -> Vec<Inline> {
    if ruby_enabled {
        return inlines.to_vec();
    }
    inlines
        .iter()
        .map(|i| match i {
            Inline::Ruby { base, .. } => Inline::Text(base.clone()),
            other => other.clone(),
        })
        .collect()
}

fn glyph(ch: char, kind: &str, x: f32, y: f32, size: f32) -> Value {
    json!({"ch": ch.to_string(), "kind": kind, "x": x, "y": y, "size": size})
}

struct Horizontal {
    pages: Vec<Vec<Value>>,
    column: usize,
    line: usize,
    chars_per_line: usize,
    lines_per_page: usize,
    em: f32,
    line_pitch: f32,
    ruby_size: f32,
}

impl Horizontal {
    fn place(&mut self, ch: char, kind: &str, size: f32, ruby: bool) {
        if self.column >= self.chars_per_line {
            self.column = 0;
            self.line += 1;
        }
        if self.line >= self.lines_per_page {
            self.line = 0;
            self.pages.push(Vec::new());
        }
        let x = self.column as f32 * self.em;
        let top = self.line as f32 * self.line_pitch;
        let page = self.pages.last_mut().unwrap();
        if ruby {
            page.push(glyph(ch, kind, x + self.em / 2.0, top, size));
        } else {
            page.push(glyph(
                ch,
                kind,
                x + self.em / 2.0,
                top + self.ruby_size,
                size,
            ));
        }
    }

    fn place_ruby(&mut self, ruby: &str) {
        let base_x = self.column as f32 * self.em;
        let top = self.line as f32 * self.line_pitch;
        let count = ruby.chars().count();
        let page = self.pages.last_mut().unwrap();
        for (i, rch) in ruby.chars().enumerate() {
            let rx = if count == 1 {
                base_x + (self.em - self.ruby_size) / 2.0
            } else {
                base_x + i as f32 * self.ruby_size
            };
            page.push(glyph(
                rch,
                "ruby",
                rx + self.ruby_size / 2.0,
                top,
                self.ruby_size,
            ));
        }
    }
}

fn layout_horizontal(
    text: &str,
    em: f32,
    line_height: f32,
    width: f32,
    height: f32,
    ruby_enabled: bool,
) -> Value {
    let inlines = strip_ruby(&parse_inline(text), ruby_enabled);
    let line_pitch = em * line_height;
    let ruby_size = em * 0.5;
    let mut cursor = Horizontal {
        pages: vec![Vec::new()],
        column: 0,
        line: 0,
        chars_per_line: ((width / em).floor() as usize).max(1),
        lines_per_page: ((height / line_pitch).floor() as usize).max(1),
        em,
        line_pitch,
        ruby_size,
    };

    for inline in &inlines {
        match inline {
            Inline::Text(s) => {
                for ch in s.chars() {
                    if ch == '\n' {
                        cursor.column = cursor.chars_per_line;
                        continue;
                    }
                    cursor.place(ch, "base", em, false);
                    cursor.column += 1;
                }
            }
            Inline::Ruby { base, ruby } => {
                for ch in base.chars() {
                    cursor.place(ch, "base", em, false);
                    if ruby_enabled {
                        cursor.place_ruby(ruby);
                    }
                    cursor.column += 1;
                }
            }
            Inline::Kenten { base, .. } => {
                for ch in base.chars() {
                    cursor.place(ch, "base", em, false);
                    cursor.column += 1;
                }
            }
        }
    }
    json!({"width": width, "height": height, "pages": cursor.pages})
}

/// Lays `text` out for the reader, vertically or horizontally.
#[must_use]
#[allow(clippy::too_many_arguments)]
pub fn layout(
    text: &str,
    em: f32,
    line_height: f32,
    width: f32,
    height: f32,
    vertical: bool,
    ruby_enabled: bool,
) -> Value {
    if !vertical {
        return layout_horizontal(text, em, line_height, width, height, ruby_enabled);
    }
    let inlines = strip_ruby(&parse_inline(text), ruby_enabled);
    let columns_per_page = ((width / (em * line_height)).floor() as usize).max(1);
    let params = LayoutParams {
        em,
        line_height,
        column_height: height,
        columns_per_page,
        ruby_scale: 0.5,
    };
    let result = layout_vertical(&inlines, &params);
    let pages: Vec<Vec<Value>> = result
        .pages
        .iter()
        .map(|page| {
            page.glyphs
                .iter()
                .map(|g| {
                    glyph(
                        g.ch,
                        match g.kind {
                            GlyphKind::Base => "base",
                            GlyphKind::Ruby => "ruby",
                        },
                        g.center_x,
                        g.top_y,
                        g.size,
                    )
                })
                .collect()
        })
        .collect();
    json!({
        "width": result.width,
        "height": result.height,
        "pages": pages,
    })
}
