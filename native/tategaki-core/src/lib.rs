//! Vertical writing core for the Rust + wgpu reader.
//!
//! This crate is a Rust mirror of the Lean 4 reference (`lean/Jlreq`,
//! `lean/App`). It parses the ruby markup, classifies characters with the
//! JLREQ classes and lays text out on an em grid as a deterministic list of
//! draw commands.

use serde::{Deserialize, Serialize};

/// One parsed inline element (mirrors `Jlreq.Inline`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Inline {
    Text(String),
    Ruby { base: String, ruby: String },
}

impl Serialize for Inline {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        match self {
            Inline::Text(text) => {
                let mut map = serializer.serialize_map(Some(2))?;
                map.serialize_entry("type", "text")?;
                map.serialize_entry("text", text)?;
                map.end()
            }
            Inline::Ruby { base, ruby } => {
                let mut map = serializer.serialize_map(Some(3))?;
                map.serialize_entry("type", "ruby")?;
                map.serialize_entry("base", base)?;
                map.serialize_entry("ruby", ruby)?;
                map.end()
            }
        }
    }
}

/// Token stream of one `<ruby>` element's inner content (mirrors `App.Seg`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum Seg {
    #[serde(rename = "text")]
    Text { text: String },
    #[serde(rename = "rbOpen")]
    RbOpen,
    #[serde(rename = "rbClose")]
    RbClose,
    #[serde(rename = "rtOpen")]
    RtOpen,
    #[serde(rename = "rtClose")]
    RtClose,
}

fn take_until(chars: &[char], stop: char) -> Option<(String, &[char])> {
    let index = chars.iter().position(|&c| c == stop)?;
    Some((chars[..index].iter().collect(), &chars[index + 1..]))
}

fn try_ruby(chars: &[char]) -> Option<(String, String, &[char])> {
    let (base, after_open) = take_until(chars, '《')?;
    if base.is_empty() {
        return None;
    }
    let (ruby, rest) = take_until(after_open, '》')?;
    if ruby.is_empty() {
        return None;
    }
    Some((base, ruby, rest))
}

/// Split a body into literal runs and ruby units.
pub fn parse_inline(input: &str) -> Vec<Inline> {
    let chars: Vec<char> = input.chars().collect();
    let mut result = Vec::new();
    let mut pending = String::new();
    let mut index = 0;

    while index < chars.len() {
        let c = chars[index];
        if c == '｜' {
            if let Some((base, ruby, rest)) = try_ruby(&chars[index + 1..]) {
                if !pending.is_empty() {
                    result.push(Inline::Text(std::mem::take(&mut pending)));
                }
                result.push(Inline::Ruby { base, ruby });
                let consumed = chars.len() - index - 1 - rest.len();
                index += consumed + 1;
                continue;
            }
        }
        pending.push(c);
        index += 1;
    }
    if !pending.is_empty() {
        result.push(Inline::Text(pending));
    }
    result
}

fn segs_text(segments: &[Seg]) -> String {
    segments
        .iter()
        .filter_map(|seg| match seg {
            Seg::Text { text } => Some(text.as_str()),
            _ => None,
        })
        .collect()
}

fn plain_or_empty(text: String) -> Vec<Inline> {
    if text.is_empty() {
        Vec::new()
    } else {
        vec![Inline::Text(text)]
    }
}

/// Reference ruby extractor (mirrors `App.extractRuby`).
pub fn extract_ruby(segments: &[Seg]) -> Vec<Inline> {
    let rt_open = segments.iter().position(|seg| matches!(seg, Seg::RtOpen));
    let Some(open) = rt_open else {
        return plain_or_empty(segs_text(segments));
    };
    let before = segs_text(&segments[..open]);
    let after = &segments[open + 1..];
    let (inner, tail) = match after.iter().position(|seg| matches!(seg, Seg::RtClose)) {
        Some(close) => (&after[..close], &after[close + 1..]),
        None => (after, &[][..]),
    };
    let mut result = vec![Inline::Ruby {
        base: before,
        ruby: segs_text(inner),
    }];
    result.extend(plain_or_empty(segs_text(tail)));
    result
}

/// Visible text: literal runs and ruby bases.
pub fn plain_text(elements: &[Inline]) -> String {
    let mut out = String::new();
    for element in elements {
        match element {
            Inline::Text(text) => out.push_str(text),
            Inline::Ruby { base, .. } => out.push_str(base),
        }
    }
    out
}

/// Readings: ruby annotations only.
pub fn reading_text(elements: &[Inline]) -> String {
    let mut out = String::new();
    for element in elements {
        if let Inline::Ruby { ruby, .. } = element {
            out.push_str(ruby);
        }
    }
    out
}

/// JLREQ Appendix A character classes, cl-01 … cl-30.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CharClass {
    Cl01,
    Cl02,
    Cl03,
    Cl04,
    Cl05,
    Cl06,
    Cl07,
    Cl08,
    Cl09,
    Cl10,
    Cl11,
    Cl12,
    Cl13,
    Cl14,
    Cl15,
    Cl16,
    Cl17,
    Cl18,
    Cl19,
    Cl20,
    Cl21,
    Cl22,
    Cl23,
    Cl24,
    Cl25,
    Cl26,
    Cl27,
    Cl28,
    Cl29,
    Cl30,
}

const OPENING: &str = "‘“（〔［｛〈《「『【｟〘〖«〝";
const CLOSING: &str = "’”〕］｝〉》」』】｠〙〗»〟";
const HYPHENS: &str = "‐〜゠–";
const DIVIDING: &str = "！？‼⁇⁈⁉";
const MIDDLE_DOTS: &str = "・：；";
const PERIODS: &str = "。．";
const COMMAS: &str = "、，";
const INSEPARABLE: &str = "—…‥〳〴〵";
const ITERATION: &str = "ヽヾゝゞ々〻";
const SMALL_KANA: &str =
    "ぁぃぅぇぉァィゥェォっゃゅょゎゕゖッャュョヮヵヶㇰㇱㇲㇳㇴㇵㇶㇷㇸㇹㇺㇻㇼㇽㇾㇿ";
const PREFIX_ABBREV: &str = "￥＄￡＃€№";
const SUFFIX_ABBREV: &str =
    "°′″℃￠％‰㏋ℓ㌃㌍㌔㌘㌢㌣㌦㌧㌫㌶㌻㍉㍊㍍㍑㍗㎎㎏㎜㎝㎞㎡㏄";
const MATH_EQUALS: &str = "＝≠≒≃≅≈≡≢＜＞≦≧≪≫≶≷⋚⋛∧∨⌅⌆⊂⊃⊄⊅⊆⊇⊊⊋∈∋∉∪∩∥∦⇒⇔↔∽∝⊥⊕⊗";
const MATH_OPERATORS: &str = "＋－×÷±∓";


impl CharClass {
    pub fn of(c: char) -> CharClass {
        if OPENING.contains(c) || matches!(c, '(' | '[' | '{' | '<' | '︵' | '﹇' | '︷' | '﹁' | '﹃' | '︻' | '︿' | '︽') {
            return CharClass::Cl01;
        }
        if CLOSING.contains(c) || matches!(c, ')' | ']' | '}' | '>' | '︶' | '﹈' | '︸' | '﹂' | '﹄' | '︼' | '︾' | '﹀') {
            return CharClass::Cl02;
        }
        if HYPHENS.contains(c) || c == '-' {
            return CharClass::Cl03;
        }
        if DIVIDING.contains(c) || matches!(c, '!' | '?' | '︕' | '︖') {
            return CharClass::Cl04;
        }
        if MIDDLE_DOTS.contains(c) || matches!(c, '･' | ':' | ';' | '｜' | '︓' | '︔') {
            return CharClass::Cl05;
        }
        if PERIODS.contains(c) || matches!(c, '.' | '︒' | '﹒') {
            return CharClass::Cl06;
        }
        if COMMAS.contains(c) || matches!(c, ',' | '︑' | '︐') {
            return CharClass::Cl07;
        }
        if INSEPARABLE.contains(c) {
            return CharClass::Cl08;
        }
        if ITERATION.contains(c) {
            return CharClass::Cl09;
        }
        if c == 'ー' || c == '丨' {
            return CharClass::Cl10;
        }
        if SMALL_KANA.contains(c) {
            return CharClass::Cl11;
        }
        if PREFIX_ABBREV.contains(c) {
            return CharClass::Cl12;
        }
        if SUFFIX_ABBREV.contains(c) {
            return CharClass::Cl13;
        }
        if c == '\u{3000}' {
            return CharClass::Cl14;
        }
        if matches!(c, '\u{3041}'..='\u{309F}') {
            return CharClass::Cl15;
        }
        if matches!(c, '\u{30A0}'..='\u{30FF}' | '\u{31F0}'..='\u{31FF}') {
            return CharClass::Cl16;
        }
        if MATH_EQUALS.contains(c) {
            return CharClass::Cl17;
        }
        if MATH_OPERATORS.contains(c) {
            return CharClass::Cl18;
        }
        if c == ' ' {
            return CharClass::Cl26;
        }
        if c.is_ascii_digit() || matches!(c, '０'..='９') {
            return CharClass::Cl24;
        }
        if c.is_ascii_alphabetic() {
            return CharClass::Cl27;
        }
        if is_cjk_char(c) {
            return CharClass::Cl19;
        }
        CharClass::Cl27
    }
}

fn is_cjk_char(c: char) -> bool {
    matches!(
        c,
        '\u{3400}'..='\u{4DBF}'
            | '\u{4E00}'..='\u{9FFF}'
            | '\u{F900}'..='\u{FAFF}'
            | '\u{20000}'..='\u{2FA1F}'
    )
}

/// JLREQ §3.1.7: classes that must not start a line.
pub fn is_head_prohibited(class: CharClass) -> bool {
    matches!(
        class,
        CharClass::Cl02
            | CharClass::Cl03
            | CharClass::Cl04
            | CharClass::Cl05
            | CharClass::Cl06
            | CharClass::Cl07
            | CharClass::Cl09
            | CharClass::Cl10
            | CharClass::Cl11
            | CharClass::Cl29
    )
}

/// JLREQ §3.1.8: classes that must not end a line.
pub fn is_tail_prohibited(class: CharClass) -> bool {
    matches!(class, CharClass::Cl01 | CharClass::Cl28)
}

/// JLREQ §3.1.10: default split prohibition (level 4, no relaxation).
pub fn can_break(before: CharClass, after: CharClass) -> bool {
    if before == CharClass::Cl01 {
        false
    } else if matches!(after, CharClass::Cl02 | CharClass::Cl06 | CharClass::Cl07) {
        false
    } else if before == CharClass::Cl08 && after == CharClass::Cl08 {
        false
    } else if before == CharClass::Cl24 && after == CharClass::Cl13 {
        false
    } else if before == CharClass::Cl27 && after == CharClass::Cl27 {
        false
    } else if before == CharClass::Cl30 && after == CharClass::Cl30 {
        false
    } else {
        true
    }
}

fn is_cjk_akiclass(class: CharClass) -> bool {
    matches!(class, CharClass::Cl15 | CharClass::Cl16 | CharClass::Cl19)
}

fn is_latin_akiclass(class: CharClass) -> bool {
    matches!(class, CharClass::Cl24 | CharClass::Cl25 | CharClass::Cl27)
}

/// Default inter-character space in eighths of an em.
pub fn aki(before: CharClass, after: CharClass) -> usize {
    if before == CharClass::Cl01 {
        0
    } else if after == CharClass::Cl02 {
        0
    } else if after == CharClass::Cl01 {
        4
    } else if before == CharClass::Cl02 {
        4
    } else if before == CharClass::Cl05 || after == CharClass::Cl05 {
        2
    } else if before == CharClass::Cl06 {
        if after == CharClass::Cl01 {
            4
        } else {
            0
        }
    } else if before == CharClass::Cl07 {
        4
    } else if before == CharClass::Cl12 || after == CharClass::Cl12 {
        4
    } else if before == CharClass::Cl13 || after == CharClass::Cl13 {
        4
    } else if is_cjk_akiclass(before) && is_latin_akiclass(after) {
        2
    } else if is_latin_akiclass(before) && is_cjk_akiclass(after) {
        2
    } else {
        0
    }
}

/// Layout parameters in logical pixels.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LayoutConfig {
    pub page_width: f32,
    pub page_height: f32,
    pub margin: f32,
    pub font_size: f32,
    pub column_gap: f32,
}

impl Default for LayoutConfig {
    fn default() -> Self {
        Self {
            page_width: 800.0,
            page_height: 1200.0,
            margin: 64.0,
            font_size: 28.0,
            column_gap: 16.0,
        }
    }
}

/// Glyph category carried by draw commands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum GlyphKind {
    Body,
    Ruby,
}

/// One draw command. Rendering consumes this list verbatim.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum DrawCommand {
    Rect {
        x: f32,
        y: f32,
        width: f32,
        height: f32,
        radius: f32,
        color: [f32; 4],
    },
    Glyph {
        ch: String,
        x: f32,
        y: f32,
        size: f32,
        color: [f32; 4],
        kind: GlyphKind,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PlacedChar {
    pub ch: char,
    pub x: f32,
    pub y: f32,
    pub ruby: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ColumnLayout {
    pub index: usize,
    pub placed: Vec<PlacedChar>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PageLayout {
    pub index: usize,
    pub columns: Vec<ColumnLayout>,
    pub commands: Vec<DrawCommand>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Layout {
    pub config: LayoutConfig,
    pub pages: Vec<PageLayout>,
}

struct Unit {
    ch: char,
    class: CharClass,
    ruby: Option<String>,
}

fn expand_units(elements: &[Inline]) -> Vec<Unit> {
    let mut units = Vec::new();
    for element in elements {
        match element {
            Inline::Text(text) => {
                for ch in text.chars() {
                    if ch == '\n' || ch == '\r' {
                        continue;
                    }
                    units.push(Unit {
                        ch,
                        class: CharClass::of(ch),
                        ruby: None,
                    });
                }
            }
            Inline::Ruby { base, ruby } => {
                let mut base_chars: Vec<char> = base.chars().collect();
                if base_chars.is_empty() {
                    // Keep the reading even when the base is empty (`｜《x》`).
                    base_chars.push('\u{3000}');
                }
                let base_len = base_chars.len();
                let mut chunks = vec![String::new(); base_len];
                // Distribute ruby characters proportionally so each base
                // character receives a contiguous vertical slice of the reading.
                let total_ruby = ruby.chars().count().max(1);
                for (index, ruby_char) in ruby.chars().enumerate() {
                    let slot = (index * base_len) / total_ruby;
                    chunks[slot.min(base_len - 1)].push(ruby_char);
                }
                for (index, ch) in base_chars.iter().enumerate() {
                    let chunk = chunks.get(index).filter(|s| !s.is_empty()).cloned();
                    units.push(Unit {
                        ch: *ch,
                        class: CharClass::of(*ch),
                        ruby: chunk,
                    });
                }
            }
        }
    }
    units
}

/// Lay out inline elements in vertical columns using the default JLREQ rules.
pub fn layout_vertical(elements: &[Inline], config: &LayoutConfig) -> Layout {
    let units = expand_units(elements);
    let columns_per_page = (((config.page_width - 2.0 * config.margin + config.column_gap)
        / (config.font_size + config.column_gap))
        .floor()
        .max(1.0)) as usize;
    let usable_height = (config.page_height - 2.0 * config.margin).max(config.font_size);
    let bottom = config.margin + usable_height;

    let mut pages: Vec<PageLayout> = Vec::new();
    let mut page = PageLayout {
        index: 0,
        columns: Vec::new(),
        commands: Vec::new(),
    };
    let mut global_column = 0usize;
    let mut start = 0usize;

    while start < units.len() {
        let mut end = start;
        let mut y = config.margin;
        while end < units.len() {
            let class = units[end].class;
            let gap = if end == start {
                0.0
            } else {
                aki(units[end - 1].class, class) as f32 / 8.0 * config.font_size
            };
            let next_y = y + gap;
            if next_y + config.font_size > bottom && end > start {
                if is_head_prohibited(class) && next_y + config.font_size <= config.page_height {
                    y = next_y + config.font_size;
                    end += 1;
                    continue;
                }
                break;
            }
            y = next_y + config.font_size;
            end += 1;
        }
        while end > start + 1
            && (is_tail_prohibited(units[end - 1].class)
                || (end < units.len()
                    && !can_break(units[end - 1].class, units[end].class)))
        {
            end -= 1;
        }

        let column_index = page.columns.len();
        let x = config.page_width
            - config.margin
            - config.font_size
            - column_index as f32 * (config.font_size + config.column_gap);

        if page.columns.is_empty() {
            page.commands.push(DrawCommand::Rect {
                x: 0.0,
                y: 0.0,
                width: config.page_width,
                height: config.page_height,
                radius: 0.0,
                color: [1.0, 1.0, 1.0, 1.0],
            });
        }

        let mut placed = Vec::new();
        let mut cursor_y = config.margin;
        let mut previous_class: Option<CharClass> = None;
        for unit in &units[start..end] {
            if let Some(prev) = previous_class {
                cursor_y += aki(prev, unit.class) as f32 / 8.0 * config.font_size;
            }
            let body_y = cursor_y;
            cursor_y += config.font_size;
            previous_class = Some(unit.class);

            placed.push(PlacedChar {
                ch: unit.ch,
                x,
                y: body_y,
                ruby: unit.ruby.clone(),
            });
            page.commands.push(DrawCommand::Glyph {
                ch: unit.ch.to_string(),
                x,
                y: body_y,
                size: config.font_size,
                color: [0.0, 0.0, 0.0, 1.0],
                kind: GlyphKind::Body,
            });

            if let Some(ruby) = &unit.ruby {
                let ruby_chars: Vec<char> = ruby.chars().collect();
                let ruby_count = ruby_chars.len().max(1) as f32;
                let ruby_size = (config.font_size * 0.5).min(config.font_size / ruby_count);
                let total_height = ruby_count * ruby_size;
                let start_y = body_y + (config.font_size - total_height) / 2.0;
                for (ribi_index, ruby_char) in ruby_chars.into_iter().enumerate() {
                    page.commands.push(DrawCommand::Glyph {
                        ch: ruby_char.to_string(),
                        x: x + config.font_size * 0.8,
                        y: start_y + ribi_index as f32 * ruby_size,
                        size: ruby_size,
                        color: [0.2, 0.2, 0.2, 1.0],
                        kind: GlyphKind::Ruby,
                    });
                }
            }
        }

        page.columns.push(ColumnLayout {
            index: global_column,
            placed,
        });
        global_column += 1;

        if page.columns.len() == columns_per_page {
            page.index = pages.len();
            pages.push(page);
            page = PageLayout {
                index: 0,
                columns: Vec::new(),
                commands: Vec::new(),
            };
        }
        start = end;
    }

    if !page.columns.is_empty() || pages.is_empty() {
        page.index = pages.len();
        pages.push(page);
    }

    Layout {
        config: config.clone(),
        pages,
    }
}
