//! Vertical layout: columns, justification, ruby, kenten, tcy/rotated runs, pages.

use serde_json::{Value, json};

use crate::RUBY_SCALE;
use crate::class::{Cls, aki, can_expand, class_of_char, is_head_prohibited, is_tail_prohibited};
use crate::glyph::{char_extent, glyph_map, horizontal_char_extent};
use crate::parser::{Token, tokens_from_elements};
use novelty_content::Element;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RubyMode {
    Mono,
    Group,
    Jukugo,
}

#[derive(Debug, Clone)]
enum Kind {
    Char(char),
    Tcy(String),
    Rotated {
        text: String,
        scale: f32,
    },
    Ruby {
        base: Vec<char>,
        ruby: Vec<char>,
        mode: RubyMode,
    },
    Kenten {
        base: Vec<char>,
        mark: char,
    },
    Empty,
}

#[derive(Debug, Clone)]
struct Measured {
    advance: f32,
    base_extent: f32,
    block_extent: f32,
    first: Cls,
    last: Cls,
    kind: Kind,
}

#[allow(clippy::too_many_lines)]
fn measure(token: &Token, em: f32, max_advance: f32) -> Measured {
    match token {
        Token::Char(ch) => {
            let cls = class_of_char(*ch);
            let extent = char_extent(*ch, em);
            Measured {
                advance: em,
                base_extent: extent,
                block_extent: extent,
                first: cls,
                last: cls,
                kind: Kind::Char(*ch),
            }
        }
        Token::Tcy(text) => {
            let width: f32 = text.chars().map(|c| char_extent(c, em)).sum();
            Measured {
                advance: em,
                base_extent: width.max(em * 0.5),
                block_extent: width.max(em * 0.5),
                first: Cls::Digit,
                last: Cls::Digit,
                kind: Kind::Tcy(text.clone()),
            }
        }
        Token::Rotated(text) => {
            let width: f32 = text.chars().map(|c| horizontal_char_extent(c, em)).sum();
            let scale = if max_advance > 0.0 && width > max_advance {
                max_advance / width
            } else {
                1.0
            };
            let chars: Vec<char> = text.chars().collect();
            let first = chars.first().map_or(Cls::Others, |c| class_of_char(*c));
            let last = chars.last().map_or(Cls::Others, |c| class_of_char(*c));
            Measured {
                advance: width * scale,
                base_extent: em * scale,
                block_extent: em * scale,
                first,
                last,
                kind: Kind::Rotated {
                    text: text.clone(),
                    scale,
                },
            }
        }
        Token::Ruby { base, ruby } => {
            let base_mapped: Vec<char> = base.iter().map(|c| glyph_map(*c)).collect();
            let ruby_mapped: Vec<char> = ruby.iter().map(|c| glyph_map(*c)).collect();
            let base_width = base_mapped
                .iter()
                .map(|c| char_extent(*c, em))
                .fold(0.0_f32, f32::max);
            let ruby_width = ruby_mapped
                .iter()
                .map(|c| char_extent(*c, em * RUBY_SCALE))
                .fold(0.0_f32, f32::max);
            let mode = if base_mapped.len() <= 1 {
                RubyMode::Mono
            } else if base_mapped.len() == ruby_mapped.len() {
                RubyMode::Jukugo
            } else {
                RubyMode::Group
            };
            let first = base_mapped
                .first()
                .map_or(Cls::Others, |c| class_of_char(*c));
            let last = base_mapped
                .last()
                .map_or(Cls::Others, |c| class_of_char(*c));
            Measured {
                advance: em * base_mapped.len() as f32,
                base_extent: base_width,
                block_extent: base_width + ruby_width,
                first,
                last,
                kind: Kind::Ruby {
                    base: base_mapped,
                    ruby: ruby_mapped,
                    mode,
                },
            }
        }
        Token::Kenten { base, mark } => {
            let base_mapped: Vec<char> = base.iter().map(|c| glyph_map(*c)).collect();
            let base_width = base_mapped
                .iter()
                .map(|c| char_extent(*c, em))
                .fold(0.0_f32, f32::max);
            let mark_mapped = glyph_map(*mark);
            let mark_width = char_extent(mark_mapped, em * RUBY_SCALE);
            let first = base_mapped
                .first()
                .map_or(Cls::Others, |c| class_of_char(*c));
            let last = base_mapped
                .last()
                .map_or(Cls::Others, |c| class_of_char(*c));
            Measured {
                advance: em * base_mapped.len() as f32,
                base_extent: base_width,
                block_extent: base_width + mark_width,
                first,
                last,
                kind: Kind::Kenten {
                    base: base_mapped,
                    mark: mark_mapped,
                },
            }
        }
        Token::NewLine => Measured {
            advance: 0.0,
            base_extent: 0.0,
            block_extent: 0.0,
            first: Cls::Others,
            last: Cls::Others,
            kind: Kind::Empty,
        },
    }
}

#[derive(Debug, Clone)]
struct Placed {
    measured: Measured,
    inline_offset: f32,
    block_offset: f32,
}

#[derive(Debug, Clone)]
struct Column {
    placed: Vec<Placed>,
    width: f32,
    #[allow(dead_code)]
    base_width: f32,
}

fn column_bottom(placed: &[Placed]) -> f32 {
    placed
        .last()
        .map_or(0.0, |p| p.inline_offset + p.measured.advance)
}

fn adjust(
    mut placed: Vec<Placed>,
    used: f32,
    is_last: bool,
    max_height: f32,
    em: f32,
) -> Vec<Placed> {
    let remaining = max_height - used;
    if placed.len() < 2 || remaining.abs() < 0.01 || (is_last && remaining > 0.0) {
        return placed;
    }
    if remaining > 0.0 {
        let gaps: Vec<usize> = (1..placed.len())
            .filter(|&i| can_expand(placed[i - 1].measured.last, placed[i].measured.first))
            .collect();
        if gaps.is_empty() {
            return placed;
        }
        let each = remaining / gaps.len() as f32;
        let mut shift = 0.0_f32;
        for (i, item) in placed.iter_mut().enumerate().skip(1) {
            if gaps.contains(&i) {
                shift += each;
            }
            item.inline_offset += shift;
        }
        return placed;
    }
    let capacities: Vec<(usize, f32)> = (1..placed.len())
        .map(|i| {
            let capacity = aki(placed[i - 1].measured.last, placed[i].measured.first) * em;
            (i, capacity)
        })
        .filter(|(_, c)| *c > 0.0)
        .collect();
    let total: f32 = capacities.iter().map(|(_, c)| *c).sum();
    if total <= 0.0 {
        return placed;
    }
    let reduction = (-remaining).min(total);
    let mut shift = 0.0_f32;
    for (i, item) in placed.iter_mut().enumerate().skip(1) {
        if let Some((_, capacity)) = capacities.iter().find(|(idx, _)| *idx == i) {
            shift = reduction.mul_add(-(capacity / total), shift);
        }
        item.inline_offset += shift;
    }
    placed
}

fn make_column(placed: Vec<Placed>, line_pitch: f32) -> Column {
    let mut max_right = line_pitch;
    let mut out = Vec::with_capacity(placed.len());
    for mut p in placed {
        let block_offset = (line_pitch - p.measured.base_extent) / 2.0;
        p.block_offset = block_offset;
        let right = block_offset + p.measured.block_extent;
        if right > max_right {
            max_right = right;
        }
        out.push(p);
    }
    Column {
        placed: out,
        width: max_right,
        base_width: line_pitch,
    }
}

/// How many of the items a column keeps, `next` being the class of what follows them. An item sent
/// on takes with it whatever may not be parted from it. Where that reaches back too far, as in
/// ぁぁぁぁ。, small kana and ー start a column after all (JLREQ 3.1.7 lets them); failing that the
/// column is just filled.
fn column_break(placed: &[Placed], next: Option<Cls>, max_height: f32, em: f32) -> usize {
    let mut slack = 0.0_f32;
    let mut full = 1;
    for (i, item) in placed.iter().enumerate().skip(1) {
        slack = aki(placed[i - 1].measured.last, item.measured.first).mul_add(em, slack);
        if column_bottom(&placed[..=i]) - slack <= max_height + 0.01 {
            full = i + 1;
        }
    }
    let find = |may_start: fn(Cls) -> bool| {
        (1..=full).rev().take(4).find(|&n| {
            let after = placed.get(n).map(|p| p.measured.first).or(next);
            after.is_none_or(|cls| {
                may_start(cls) && !is_tail_prohibited(placed[n - 1].measured.last)
            })
        })
    };
    find(|cls| !is_head_prohibited(cls))
        .or_else(|| {
            find(|cls| !is_head_prohibited(cls) || matches!(cls, Cls::Sutegana | Cls::Prolonged))
        })
        .unwrap_or(full)
}

fn build_columns(tokens: &[Token], max_height: f32, em: f32, line_pitch: f32) -> Vec<Column> {
    let mut columns = Vec::new();
    let mut index = 0_usize;
    let mut pending_empty = false;
    loop {
        if pending_empty {
            pending_empty = false;
            columns.push(Column {
                placed: Vec::new(),
                width: 0.0,
                base_width: line_pitch,
            });
            continue;
        }
        let mut placed: Vec<Placed> = Vec::new();
        let mut used = 0.0_f32;
        let mut next = None;
        while index < tokens.len() && !matches!(tokens[index], Token::NewLine) {
            let measured = measure(&tokens[index], em, max_height);
            let gap = if placed.is_empty() {
                0.0
            } else {
                aki(placed.last().unwrap().measured.last, measured.first) * em
            };
            let needed = used + gap + measured.advance;
            if needed > max_height && !placed.is_empty() && !is_head_prohibited(measured.first) {
                next = Some(measured.first);
                break;
            }
            let inline_offset = used + gap;
            placed.push(Placed {
                measured,
                inline_offset,
                block_offset: 0.0,
            });
            used = inline_offset + placed.last().unwrap().measured.advance;
            index += 1;
        }
        if !placed.is_empty() {
            let kept = column_break(&placed, next, max_height, em);
            index -= placed.len() - kept;
            placed.truncate(kept);
        }
        // Only now is it known whether the paragraph ends here.
        let is_last = matches!(tokens.get(index), None | Some(Token::NewLine));
        if index < tokens.len() && is_last {
            index += 1;
            pending_empty = true;
        }
        if placed.is_empty() {
            if pending_empty {
                continue;
            }
            break;
        }
        let used = column_bottom(&placed);
        columns.push(make_column(
            adjust(placed, used, is_last, max_height, em),
            line_pitch,
        ));
        if index >= tokens.len() && !pending_empty {
            break;
        }
    }
    columns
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

/// One upright character. Few fonts have a vertical wave dash, so the horizontal one is turned.
fn char_op(ch: char, x: f32, y: f32, size: f32) -> Value {
    if matches!(ch, '〜' | '～') {
        rotated_op(&ch.to_string(), x, y, size, 1.0)
    } else {
        text_op(&ch.to_string(), x, y, size)
    }
}

fn emit_item(p: &Placed, x: f32, em: f32, ops: &mut Vec<Value>) {
    let y = p.inline_offset;
    match &p.measured.kind {
        Kind::Char(ch) => {
            let extent = char_extent(*ch, em);
            let dx = x + (p.measured.base_extent - extent) / 2.0;
            ops.push(char_op(*ch, dx, y, em));
        }
        Kind::Tcy(text) => {
            ops.push(text_op(text, x, y, em));
        }
        Kind::Rotated { text, scale } => {
            ops.push(rotated_op(text, x, y, em, *scale));
        }
        Kind::Ruby { base, ruby, mode } => {
            let base_width = p.measured.base_extent;
            let ruby_size = em * RUBY_SCALE;
            let ruby_width = ruby
                .iter()
                .map(|c| char_extent(*c, ruby_size))
                .fold(0.0_f32, f32::max);
            for (i, ch) in base.iter().enumerate() {
                let extent = char_extent(*ch, em);
                let dx = x + (base_width - extent) / 2.0;
                ops.push(char_op(*ch, dx, (i as f32).mul_add(em, y), em));
            }
            if ruby.is_empty() {
                return;
            }
            let ruby_count = ruby.len();
            let ruby_advance = ruby_size;
            let base_inline = em * base.len() as f32;
            let ruby_inline = ruby_advance * ruby_count as f32;
            let extra = base_inline - ruby_inline;
            let (start, gap) = match mode {
                RubyMode::Jukugo => (0.0, 0.0),
                RubyMode::Mono => (extra / 2.0, 0.0),
                RubyMode::Group => {
                    if ruby_count <= 1 {
                        (extra / 2.0, 0.0)
                    } else {
                        let unit = extra / (ruby_count as f32 * 2.0);
                        (unit, unit * 2.0)
                    }
                }
            };
            for (i, ch) in ruby.iter().enumerate() {
                let extent = char_extent(*ch, ruby_size);
                let dx = x + base_width + (ruby_width - extent) / 2.0;
                let dy = match mode {
                    RubyMode::Jukugo => {
                        let cell_top = (i as f32).mul_add(em, y);
                        cell_top + (em - ruby_advance) / 2.0
                    }
                    _ => (i as f32).mul_add(ruby_advance + gap, y + start),
                };
                ops.push(char_op(*ch, dx, dy, ruby_size));
            }
        }
        Kind::Kenten { base, mark } => {
            let base_width = p.measured.base_extent;
            let mark_size = em * RUBY_SCALE;
            let mark_height = char_extent(*mark, mark_size);
            for (i, ch) in base.iter().enumerate() {
                let extent = char_extent(*ch, em);
                let dx = x + (base_width - extent) / 2.0;
                let dy = (i as f32).mul_add(em, y);
                ops.push(char_op(*ch, dx, dy, em));
                let mark_x = dx + extent;
                let mark_y = dy + (em - mark_height) / 2.0;
                ops.push(char_op(*mark, mark_x, mark_y, mark_size));
            }
        }
        Kind::Empty => {}
    }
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
    let line_pitch = em * line_height;
    let columns = build_columns(&tokens, height, em, line_pitch);
    let total_width: f32 = columns.iter().map(|c| c.width).sum();

    if !page_flip {
        let mut ops = Vec::new();
        let mut next_x = total_width;
        for column in &columns {
            let column_x = next_x - column.width;
            for p in &column.placed {
                emit_item(p, column_x + p.block_offset, em, &mut ops);
            }
            next_x = column_x;
        }
        return json!({
            "width": width,
            "height": height,
            "contentWidth": total_width,
            "contentHeight": height,
            "pages": [ops],
        });
    }

    let mut pages: Vec<Vec<Value>> = Vec::new();
    let mut current: Vec<&Column> = Vec::new();
    let mut current_width = 0.0_f32;
    for column in &columns {
        if current.is_empty() || current_width + column.width <= width {
            current.push(column);
            current_width += column.width;
        } else {
            pages.push(render_page(&current, current_width, width, em));
            current = vec![column];
            current_width = column.width;
        }
    }
    if !current.is_empty() {
        pages.push(render_page(&current, current_width, width, em));
    }
    json!({
        "width": width,
        "height": height,
        "contentWidth": width,
        "contentHeight": height,
        "pages": pages,
    })
}

fn render_page(columns: &[&Column], content_width: f32, page_width: f32, em: f32) -> Vec<Value> {
    let mut ops = Vec::new();
    let horizontal_padding = (page_width - content_width) / 2.0;
    let mut next_x = page_width - horizontal_padding.max(0.0);
    for column in columns {
        let column_x = next_x - column.width;
        for p in &column.placed {
            emit_item(p, column_x + p.block_offset, em, &mut ops);
        }
        next_x = column_x;
    }
    ops
}
