//! Horizontal (yokogaki) layout for vertical scrolling.

use serde_json::{Value, json};

use crate::content::Element;
use crate::tategaki::RUBY_SCALE;
use crate::tategaki::class::{class_of_char, is_head_prohibited};
use crate::tategaki::glyph::char_extent;
use crate::tategaki::vertical::text_op;

/// Horizontal (yokogaki) layout for a vertical scroll view.
pub fn layout_horizontal(
    elements: &[Element],
    em: f32,
    line_height: f32,
    width: f32,
    ruby_enabled: bool,
) -> Value {
    let line_pitch = em
        * if ruby_enabled {
            line_height.max(1.8)
        } else {
            line_height
        };
    let ruby_size = em * RUBY_SCALE;
    let mut ops: Vec<Value> = Vec::new();
    let mut x = 0.0_f32;
    let mut line = 0_usize;

    let base_y = |line: usize| line as f32 * line_pitch + (line_pitch - em) * 0.5;

    let next_line = |x: &mut f32, line: &mut usize| {
        *x = 0.0;
        *line += 1;
    };

    for element in elements {
        match element {
            Element::NewLine => next_line(&mut x, &mut line),
            Element::Text(text) => {
                let chars: Vec<char> = text.chars().collect();
                for (idx, &ch) in chars.iter().enumerate() {
                    if ch == '\n' {
                        next_line(&mut x, &mut line);
                        continue;
                    }
                    let w = char_extent(ch, em);
                    let next = chars.get(idx + 1).copied();
                    if x > 0.0 && x + w > width {
                        let allow_overflow =
                            next.is_some_and(|n| is_head_prohibited(class_of_char(n)));
                        if !allow_overflow {
                            next_line(&mut x, &mut line);
                        }
                    }
                    ops.push(text_op(&ch.to_string(), x, base_y(line), em));
                    x += w;
                }
            }
            Element::Ruby { base, ruby } => {
                let base_chars: Vec<char> = base.chars().collect();
                let base_width: f32 = base_chars.iter().map(|c| char_extent(*c, em)).sum();
                if x > 0.0 && x + base_width > width {
                    next_line(&mut x, &mut line);
                }
                let start_x = x;
                let y = base_y(line);
                for (i, ch) in base_chars.iter().enumerate() {
                    let dx: f32 = base_chars[..i].iter().map(|c| char_extent(*c, em)).sum();
                    ops.push(text_op(&ch.to_string(), start_x + dx, y, em));
                }
                if ruby_enabled {
                    let ruby_chars: Vec<char> = ruby.chars().collect();
                    let ruby_width: f32 =
                        ruby_chars.iter().map(|c| char_extent(*c, ruby_size)).sum();
                    let mut rx = start_x + (base_width - ruby_width) / 2.0;
                    let ry = y - ruby_size * 0.5;
                    for ch in &ruby_chars {
                        ops.push(text_op(&ch.to_string(), rx, ry, ruby_size));
                        rx += char_extent(*ch, ruby_size);
                    }
                }
                x += base_width;
            }
            Element::Kenten { base, mark } => {
                let base_chars: Vec<char> = base.chars().collect();
                let base_width: f32 = base_chars.iter().map(|c| char_extent(*c, em)).sum();
                if x > 0.0 && x + base_width > width {
                    next_line(&mut x, &mut line);
                }
                let start_x = x;
                let y = base_y(line);
                let mark_char = mark.chars().next().unwrap_or('・');
                let mut dx = 0.0_f32;
                for ch in &base_chars {
                    let w = char_extent(*ch, em);
                    ops.push(text_op(&ch.to_string(), start_x + dx, y, em));
                    let mark_x = start_x + dx + (w - ruby_size) / 2.0;
                    ops.push(text_op(
                        &mark_char.to_string(),
                        mark_x,
                        y - ruby_size * 0.6,
                        ruby_size,
                    ));
                    dx += w;
                }
                x += base_width;
            }
        }
    }
    let content_height = (line + 1) as f32 * line_pitch;
    json!({
        "width": width,
        "height": content_height,
        "contentWidth": width,
        "contentHeight": content_height,
        "pages": [ops],
    })
}
