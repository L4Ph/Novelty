//! Inline content model and ruby markup, mirroring `lean/Jlreq/Inline.lean`
//! and `lean/App/Ruby.lean`.

use alloc::format;
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;
use core::mem::take;

/// One inline unit of an episode body.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Inline {
    Text(String),
    Ruby {
        base: String,
        ruby: String,
    },
    /// `＃base《mark》`: emphasis dots (傍点) next to each base character.
    Kenten {
        base: String,
        mark: String,
    },
}

impl Inline {
    #[must_use]
    pub fn render(&self) -> String {
        match self {
            Self::Text(chars) => chars.clone(),
            Self::Ruby { base, ruby } => format!("｜{base}《{ruby}》"),
            Self::Kenten { base, mark } => format!("＃{base}《{mark}》"),
        }
    }
}

/// Surface syntax of a body as the spec defines it.
pub fn render_inline(list: &[Inline]) -> String {
    list.iter().map(Inline::render).collect()
}

/// Read `base《ruby》` from the characters following a `｜` or `＃`.
fn try_ruby(chars: &[char]) -> Option<(String, String, &[char])> {
    let open = chars.iter().position(|&c| c == '《')?;
    let base = &chars[..open];
    if base.is_empty() {
        return None;
    }
    let after = &chars[open + 1..];
    let close = after.iter().position(|&c| c == '》')?;
    let ruby = &after[..close];
    if ruby.is_empty() {
        return None;
    }
    Some((
        base.iter().collect(),
        ruby.iter().collect(),
        &after[close + 1..],
    ))
}

/// Split a body into literal runs and ruby units.
///
/// Only the explicit `｜` form is ruby markup; a bare `《...》` stays literal.
/// Malformed markup never drops characters: it is kept as text.
#[must_use]
pub fn parse_inline(input: &str) -> Vec<Inline> {
    let chars: Vec<char> = input.chars().collect();
    let mut out = Vec::new();
    let mut pending = String::new();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '｜'
            && let Some((base, ruby, rest)) = try_ruby(&chars[i + 1..])
        {
            if !pending.is_empty() {
                out.push(Inline::Text(take(&mut pending)));
            }
            out.push(Inline::Ruby { base, ruby });
            i = chars.len() - rest.len();
            continue;
        }
        if chars[i] == '＃'
            && let Some((base, mark, rest)) = try_ruby(&chars[i + 1..])
        {
            if !pending.is_empty() {
                out.push(Inline::Text(take(&mut pending)));
            }
            out.push(Inline::Kenten { base, mark });
            i = chars.len() - rest.len();
            continue;
        }
        pending.push(chars[i]);
        i += 1;
    }
    if !pending.is_empty() {
        out.push(Inline::Text(pending));
    }
    out
}

/// Token stream of one `<ruby>` element's inner content.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Seg {
    Text(String),
    RbOpen,
    RbClose,
    RtOpen,
    RtClose,
}

fn segs_text(segs: &[Seg]) -> String {
    let mut out = String::new();
    for seg in segs {
        if let Seg::Text(t) = seg {
            out.push_str(t);
        }
    }
    out
}

fn plain_or_empty(text: String) -> Vec<Inline> {
    if text.is_empty() {
        Vec::new()
    } else {
        vec![Inline::Text(text)]
    }
}

/// Reference implementation of the HTML ruby extractor.
///
/// The visible base is everything before `<rt>`; the reading is everything
/// until `</rt>`. Nothing is dropped, even when `<rb>` is missing or `</rt>`
/// is unterminated.
#[must_use]
pub fn extract_ruby(segs: &[Seg]) -> Vec<Inline> {
    let Some(rt_open) = segs.iter().position(|s| *s == Seg::RtOpen) else {
        return plain_or_empty(segs_text(segs));
    };
    let before = &segs[..rt_open];
    let after = &segs[rt_open + 1..];
    let rt_close = after.iter().position(|s| *s == Seg::RtClose);
    let (inner, tail) =
        rt_close.map_or_else(|| (after, &[][..]), |i| (&after[..i], &after[i + 1..]));
    let mut out = vec![Inline::Ruby {
        base: segs_text(before),
        ruby: segs_text(inner),
    }];
    out.extend(plain_or_empty(segs_text(tail)));
    out
}
