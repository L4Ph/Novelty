//! Horizontal (yokogaki) layout for vertical scrolling.

use serde_json::{Value, json};

use crate::RUBY_SCALE;
use crate::class::class_of_char;
use crate::glyph::{char_box, char_extent};
use crate::line::{Kind, Measured, Placed, break_lines, class_ends, place_ruby};
use crate::parser::Token;
use crate::vertical::text_op;
use novelty_content::Element;

/// Every character as itself, with the words of the Latin script and the numbers kept whole
/// unless one is wider than the line.
fn tokens_of(elements: &[Element], ruby_enabled: bool, em: f32, width: f32) -> Vec<Token> {
    let mut out = Vec::new();
    let push_text = |text: &str, out: &mut Vec<Token>| {
        let mut word = String::new();
        for ch in text.chars().chain(['\n']) {
            if ch.is_ascii_graphic() {
                word.push(ch);
                continue;
            }
            if !word.is_empty() {
                let whole: f32 = word.chars().map(|c| char_extent(c, em)).sum();
                if whole > width {
                    out.extend(word.chars().map(Token::Char));
                } else {
                    out.push(Token::Rotated(word.clone()));
                }
                word.clear();
            }
            out.push(if ch == '\n' {
                Token::NewLine
            } else {
                Token::Char(ch)
            });
        }
        out.pop(); // The newline that closed the last word.
    };
    for element in elements {
        match element {
            Element::NewLine => out.push(Token::NewLine),
            Element::Ruby { base, ruby } if ruby_enabled => out.push(Token::Ruby {
                base: base.chars().collect(),
                ruby: ruby.chars().collect(),
            }),
            Element::Text(text) | Element::Ruby { base: text, .. } => push_text(text, &mut out),
            Element::Kenten { base, mark } => {
                let mark = mark.chars().next().unwrap_or('・');
                out.extend(base.chars().map(|base| Token::Kenten { base, mark }));
            }
        }
    }
    out
}

fn measure(token: &Token, em: f32) -> Option<Measured> {
    let plain = |kind, advance, shift, (first, last)| Measured {
        kind,
        advance,
        shift,
        base_extent: em,
        block_extent: em,
        overhang: 0.0,
        first,
        last,
    };
    Some(match token {
        Token::Char(ch) => {
            let (advance, shift) = char_box(*ch, char_extent(*ch, em), em);
            plain(Kind::Char(*ch), advance, shift, class_ends(&[*ch]))
        }
        Token::Tcy(text) | Token::Rotated(text) => {
            let chars: Vec<char> = text.chars().collect();
            let kind = Kind::Run {
                text: text.clone(),
                scale: 1.0,
            };
            let advance = chars.iter().map(|c| char_extent(*c, em)).sum();
            plain(kind, advance, 0.0, class_ends(&chars))
        }
        Token::Ruby { base, ruby } => {
            let cells: Vec<f32> = base.iter().map(|c| char_extent(*c, em)).collect();
            let (advance, shift, ruby_at, overhang) = place_ruby(&cells, ruby, em);
            let kind = Kind::Ruby {
                base: base.clone(),
                ruby: ruby.clone(),
                ruby_at,
            };
            Measured {
                overhang,
                ..plain(kind, advance, shift, class_ends(base))
            }
        }
        Token::Kenten { base, mark } => {
            let kind = Kind::Kenten {
                base: *base,
                mark: *mark,
            };
            let class = class_of_char(*base);
            plain(kind, char_extent(*base, em), 0.0, (class, class))
        }
        Token::NewLine => return None,
    })
}

fn emit(p: &Placed, y: f32, em: f32, ops: &mut Vec<Value>) {
    let small = em * RUBY_SCALE;
    let x = p.inline_offset + p.measured.shift;
    match &p.measured.kind {
        Kind::Char(ch) => ops.push(text_op(&ch.to_string(), x, y, em)),
        Kind::Tcy(text) | Kind::Run { text, .. } => ops.push(text_op(text, x, y, em)),
        Kind::Ruby {
            base,
            ruby,
            ruby_at,
        } => {
            let mut at = x;
            for ch in base {
                ops.push(text_op(&ch.to_string(), at, y, em));
                at += char_extent(*ch, em);
            }
            for (ch, at) in ruby.iter().zip(ruby_at) {
                let rx = p.inline_offset + at;
                ops.push(text_op(&ch.to_string(), rx, y - small, small));
            }
        }
        Kind::Kenten { base, mark } => {
            ops.push(text_op(&base.to_string(), x, y, em));
            let mark_x = x + (char_extent(*base, em) - char_extent(*mark, small)) / 2.0;
            ops.push(text_op(&mark.to_string(), mark_x, y - small, small));
        }
    }
}

/// Horizontal (yokogaki) layout for a vertical scroll view.
#[must_use]
pub fn layout_horizontal(
    elements: &[Element],
    em: f32,
    line_height: f32,
    width: f32,
    ruby_enabled: bool,
) -> Value {
    let pitch = em * line_height;
    let tokens = tokens_of(elements, ruby_enabled, em, width);
    let lines = break_lines(&tokens, width, em, |token| measure(token, em));
    let mut ops: Vec<Value> = Vec::new();
    for (i, line) in lines.iter().enumerate() {
        let y = (i as f32).mul_add(pitch, (pitch - em) / 2.0);
        for p in line {
            emit(p, y, em, &mut ops);
        }
    }
    let content_height = lines.len().max(1) as f32 * pitch;
    json!({
        "width": width,
        "height": content_height,
        "contentWidth": width,
        "contentHeight": content_height,
        "pages": [ops],
    })
}
