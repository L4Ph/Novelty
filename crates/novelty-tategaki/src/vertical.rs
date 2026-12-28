//! Vertical layout: columns of characters, ruby, kenten and turned runs, and pages of them.

use serde_json::{Value, json};

use crate::RUBY_SCALE;
use crate::class::{Cls, class_of_char};
use crate::glyph::{char_box, char_extent, glyph_map};
use crate::line::{Kind, Measured, Placed, break_lines, class_ends, place_ruby};
use crate::parser::{Token, tokens_from_elements};
use novelty_content::Element;

fn measure(token: &Token, em: f32, height: f32) -> Option<Measured> {
    let plain = |kind, advance, shift, extent, (first, last)| Measured {
        kind,
        advance,
        shift,
        base_extent: extent,
        block_extent: extent,
        overhang: 0.0,
        first,
        last,
    };
    Some(match token {
        Token::Char(ch) => {
            let (advance, shift) = char_box(*ch, em, em);
            let extent = char_extent(*ch, em);
            plain(Kind::Char(*ch), advance, shift, extent, class_ends(&[*ch]))
        }
        Token::Tcy(text) => {
            let extent = text.chars().map(|c| char_extent(c, em)).sum();
            let kind = Kind::Tcy(text.clone());
            plain(kind, em, 0.0, extent, (Cls::Digit, Cls::Digit))
        }
        Token::Rotated(text) => {
            let chars: Vec<char> = text.chars().collect();
            let whole: f32 = chars.iter().map(|c| char_extent(*c, em)).sum();
            let scale = if whole > height { height / whole } else { 1.0 };
            let kind = Kind::Run {
                text: text.clone(),
                scale,
            };
            plain(kind, whole * scale, 0.0, em * scale, class_ends(&chars))
        }
        Token::Ruby { base, ruby } => {
            let base: Vec<char> = base.iter().map(|c| glyph_map(*c)).collect();
            let ruby: Vec<char> = ruby.iter().map(|c| glyph_map(*c)).collect();
            let (advance, shift, ruby_at, overhang) = place_ruby(&vec![em; base.len()], &ruby, em);
            let class = class_ends(&base);
            let kind = Kind::Ruby {
                base,
                ruby,
                ruby_at,
            };
            Measured {
                overhang,
                block_extent: em.mul_add(RUBY_SCALE, em),
                ..plain(kind, advance, shift, em, class)
            }
        }
        Token::Kenten { base, mark } => {
            let base = glyph_map(*base);
            let kind = Kind::Kenten {
                base,
                mark: glyph_map(*mark),
            };
            let class = class_of_char(base);
            Measured {
                block_extent: em.mul_add(RUBY_SCALE, em),
                ..plain(kind, em, 0.0, em, (class, class))
            }
        }
        Token::NewLine => return None,
    })
}

pub(crate) fn text_op(text: &str, x: f32, y: f32, size: f32) -> Value {
    json!({"t": "text", "text": text, "x": x, "y": y, "size": size})
}

fn rotated_op(text: &str, x: f32, y: f32, size: f32, scale: f32) -> Value {
    json!({
        "t": "text",
        "text": text,
        "x": x,
        "y": y,
        "size": size,
        "scale": scale,
        "rotate": true,
        "boxWidth": size * scale,
    })
}

/// One upright character. The canvas cannot ask the font for its vertical forms (`vert`): those
/// with a code point come from `glyph_map`, ー and 〜 are turned, and the small kana move to the
/// upper right by what they do in the font.
fn char_op(ch: char, x: f32, y: f32, size: f32) -> Value {
    if matches!(ch, 'ー' | '〜' | '～') {
        return rotated_op(&ch.to_string(), x, y, size, 1.0);
    }
    if class_of_char(ch) == Cls::Sutegana {
        let away = size * 0.14;
        return text_op(&ch.to_string(), x + away, y - away, size);
    }
    text_op(&ch.to_string(), x, y, size)
}

fn emit(p: &Placed, x: f32, em: f32, ops: &mut Vec<Value>) {
    let small = em * RUBY_SCALE;
    let y = p.inline_offset + p.measured.shift;
    match &p.measured.kind {
        Kind::Char(ch) => ops.push(char_op(*ch, x, y, em)),
        Kind::Tcy(text) => ops.push(text_op(text, x, y, em)),
        Kind::Run { text, scale } => ops.push(rotated_op(text, x, y, em, *scale)),
        Kind::Ruby {
            base,
            ruby,
            ruby_at,
        } => {
            for (i, ch) in base.iter().enumerate() {
                let dx = (em - char_extent(*ch, em)) / 2.0;
                ops.push(char_op(*ch, x + dx, (i as f32).mul_add(em, y), em));
            }
            for (ch, at) in ruby.iter().zip(ruby_at) {
                ops.push(char_op(*ch, x + em, p.inline_offset + at, small));
            }
        }
        Kind::Kenten { base, mark } => {
            ops.push(char_op(*base, x, y, em));
            ops.push(char_op(*mark, x + em, y + (em - small) / 2.0, small));
        }
    }
}

struct Column {
    placed: Vec<Placed>,
    width: f32,
}

/// Draws columns from `right` to the left.
fn draw(columns: &[Column], right: f32, pitch: f32, em: f32) -> Vec<Value> {
    let mut ops = Vec::new();
    let mut x = right;
    for column in columns {
        x -= column.width;
        for p in &column.placed {
            emit(p, x + (pitch - p.measured.base_extent) / 2.0, em, &mut ops);
        }
    }
    ops
}

/// Vertical layout result: `{ width, height, contentWidth, contentHeight, pages }`.
#[allow(clippy::too_many_arguments)]
#[must_use]
pub fn layout_vertical(
    elements: &[Element],
    em: f32,
    line_height: f32,
    width: f32,
    height: f32,
    ruby_enabled: bool,
    page_flip: bool,
) -> Value {
    let tokens = tokens_from_elements(elements, ruby_enabled);
    let pitch = em * line_height;
    // Ruby stands in the space between two columns, and widens only a pitch that has too little.
    let columns: Vec<Column> = break_lines(&tokens, height, em, |t| measure(t, em, height))
        .into_iter()
        .map(|placed| Column {
            width: placed
                .iter()
                .fold(pitch, |wide, p| wide.max(p.measured.block_extent)),
            placed,
        })
        .collect();
    let total = |columns: &[Column]| columns.iter().map(|c| c.width).sum::<f32>();

    if !page_flip {
        let content_width = total(&columns);
        return json!({
            "width": width,
            "height": height,
            "contentWidth": content_width,
            "contentHeight": height,
            "pages": [draw(&columns, content_width, pitch, em)],
        });
    }

    let mut pages: Vec<Vec<Value>> = Vec::new();
    let mut rest = columns.as_slice();
    while !rest.is_empty() {
        let mut fits = 1;
        while fits < rest.len() && total(&rest[..=fits]) <= width {
            fits += 1;
        }
        let (page, after) = rest.split_at(fits);
        // Every page starts at one place, the last with its few columns too.
        let margin = ((width % pitch) / 2.0).min((width - total(page)) / 2.0);
        pages.push(draw(page, width - margin.max(0.0), pitch, em));
        rest = after;
    }
    json!({
        "width": width,
        "height": height,
        "contentWidth": width,
        "contentHeight": height,
        "pages": pages,
    })
}
