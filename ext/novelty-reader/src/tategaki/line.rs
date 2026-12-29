//! Breaking tokens into lines, the same for columns and for rows: 禁則, 空き and justification.
//! `inline` runs along the line, `block` across it.

use crate::tategaki::RUBY_SCALE;
use crate::tategaki::class::{
    Cls, aki, can_expand, class_of_char, is_head_prohibited, may_part, may_part_at_need,
};
use crate::tategaki::glyph::char_extent;
use crate::tategaki::parser::Token;

#[derive(Debug, Clone)]
pub enum Kind {
    Char(char),
    Tcy(String),
    Run {
        text: String,
        scale: f32,
    },
    /// `ruby_at` is where each character of the ruby starts, from the start of the item.
    Ruby {
        base: Vec<char>,
        ruby: Vec<char>,
        ruby_at: Vec<f32>,
    },
    Kenten {
        base: char,
        mark: char,
    },
}

#[derive(Debug, Clone)]
pub struct Measured {
    pub kind: Kind,
    /// How far the line goes on.
    pub advance: f32,
    /// Where the glyph is drawn, from where the item starts.
    pub shift: f32,
    pub base_extent: f32,
    pub block_extent: f32,
    /// How far the ruby reaches past the item on either side.
    pub overhang: f32,
    pub first: Cls,
    pub last: Cls,
}

#[derive(Debug, Clone)]
pub struct Placed {
    pub measured: Measured,
    pub inline_offset: f32,
}

/// Places ruby over `cells`, the widths of its base: one to a character when there are as many,
/// else spread over the whole. Returns the advance, where the base starts in it, where each
/// character of the ruby does, and how far the ruby reaches past either side.
pub fn place_ruby(cells: &[f32], ruby: &[char], em: f32) -> (f32, f32, Vec<f32>, f32) {
    let size = em * RUBY_SCALE;
    let widths: Vec<f32> = ruby.iter().map(|c| char_extent(*c, size)).collect();
    let base: f32 = cells.iter().sum();
    let total: f32 = widths.iter().sum();
    if cells.len() > 1 && cells.len() == ruby.len() {
        let mut at = 0.0;
        let starts = cells
            .iter()
            .zip(&widths)
            .map(|(cell, width)| {
                let start = at + (cell - width) / 2.0;
                at += cell;
                start
            })
            .collect();
        return (base, 0.0, starts, 0.0);
    }
    // Longer than its base, ruby may reach a quarter em over what stands next to it.
    let advance = base.max(em.mul_add(-0.5, total));
    let spread = if total < base && ruby.len() > 1 {
        (base - total) / ruby.len() as f32
    } else {
        0.0
    };
    let mut at = if spread > 0.0 {
        spread / 2.0
    } else {
        (advance - total) / 2.0
    };
    let overhang = (-at).max(0.0);
    let starts = widths
        .iter()
        .map(|width| {
            let start = at;
            at += width + spread;
            start
        })
        .collect();
    (advance, (advance - base) / 2.0, starts, overhang)
}

pub fn class_ends(chars: &[char]) -> (Cls, Cls) {
    let of = |ch: Option<&char>| ch.map_or(Cls::Others, |c| class_of_char(*c));
    (of(chars.first()), of(chars.last()))
}

/// The space between two items, 空き.
fn space(previous: &Measured, next: &Measured, em: f32) -> f32 {
    f32::from(aki(previous.last, next.first)) / 8.0 * em
}

/// The space between two items that no justification takes away: 0, or room for two rubies.
fn apart(previous: &Measured, next: &Measured) -> f32 {
    if previous.overhang > 0.0 && next.overhang > 0.0 {
        previous.overhang + next.overhang
    } else {
        0.0
    }
}

fn line_end(placed: &[Placed]) -> f32 {
    placed
        .last()
        .map_or(0.0, |p| p.inline_offset + p.measured.advance)
}

fn justify(placed: &mut [Placed], is_last: bool, length: f32, em: f32) {
    let remaining = length - line_end(placed);
    if placed.len() < 2 || remaining.abs() < 0.01 || (is_last && remaining > 0.0) {
        return;
    }
    // Room is made evenly wherever it may be, and taken only from the 空き.
    let shares: Vec<f32> = (1..placed.len())
        .map(|i| {
            let (previous, next) = (&placed[i - 1].measured, &placed[i].measured);
            if remaining < 0.0 {
                space(previous, next, em)
            } else if can_expand(previous.last, next.first) {
                1.0
            } else {
                0.0
            }
        })
        .collect();
    let total: f32 = shares.iter().sum();
    if total <= 0.0 {
        return;
    }
    let change = if remaining < 0.0 {
        remaining.max(-total)
    } else {
        remaining
    };
    let mut moved = 0.0_f32;
    for (item, share) in placed.iter_mut().skip(1).zip(&shares) {
        moved += change * share / total;
        item.inline_offset += moved;
    }
}

/// How many of the items a line keeps, `next` being the class of what follows them. An item sent
/// on takes with it whatever may not be parted from it. Where that reaches back too far, as in
/// ぁぁぁぁ。, small kana, ー and 々 start a line after all; failing that the line is just filled.
fn line_break(placed: &[Placed], next: Option<Cls>, length: f32, em: f32) -> usize {
    let mut slack = 0.0_f32;
    let mut full = 1;
    for (i, item) in placed.iter().enumerate().skip(1) {
        slack += space(&placed[i - 1].measured, &item.measured, em);
        if line_end(&placed[..=i]) - slack <= length + 0.01 {
            full = i + 1;
        }
    }
    let find = |may_part: fn(Cls, Cls) -> bool| {
        (1..=full).rev().take(4).find(|&n| {
            let after = placed.get(n).map(|p| p.measured.first).or(next);
            after.is_none_or(|after| may_part(placed[n - 1].measured.last, after))
        })
    };
    find(may_part)
        .or_else(|| find(may_part_at_need))
        .unwrap_or(full)
}

/// Breaks the tokens into lines of `length`. An empty line is a blank one of the text; those at
/// its end are left out.
pub fn break_lines(
    tokens: &[Token],
    length: f32,
    em: f32,
    measure: impl Fn(&Token) -> Option<Measured>,
) -> Vec<Vec<Placed>> {
    let mut lines: Vec<Vec<Placed>> = Vec::new();
    let mut index = 0_usize;
    let mut starts_paragraph = true;
    while index < tokens.len() {
        let mut placed: Vec<Placed> = Vec::new();
        let mut next = None;
        while let Some(measured) = tokens.get(index).and_then(&measure) {
            let inline_offset = match placed.last() {
                Some(last) => {
                    line_end(&placed)
                        + space(&last.measured, &measured, em)
                        + apart(&last.measured, &measured)
                }
                // A bracket stands at the very head of a line, but not of a paragraph.
                None if starts_paragraph && measured.first == Cls::Opening => -measured.shift,
                None => 0.0,
            };
            if inline_offset + measured.advance > length + 0.01
                && !placed.is_empty()
                && !is_head_prohibited(measured.first)
            {
                next = Some(measured.first);
                break;
            }
            placed.push(Placed {
                measured,
                inline_offset,
            });
            index += 1;
        }
        if !placed.is_empty() {
            let kept = line_break(&placed, next, length, em);
            index -= placed.len() - kept;
            placed.truncate(kept);
        }
        // Only now is it known whether the paragraph ends here.
        let is_last = matches!(tokens.get(index), None | Some(Token::NewLine));
        justify(&mut placed, is_last, length, em);
        lines.push(placed);
        starts_paragraph = is_last;
        if is_last {
            index += 1;
        }
    }
    while lines.last().is_some_and(Vec::is_empty) {
        lines.pop();
    }
    lines
}

/// What holds of any text at any length, whatever it takes to get there.
#[cfg(test)]
mod laws {
    use super::*;
    use crate::tategaki::glyph::char_box;
    use proptest::prelude::*;

    const EM: f32 = 8.0;

    fn measure(token: &Token) -> Option<Measured> {
        let (kind, advance, overhang, (first, last)) = match token {
            Token::Char(ch) => {
                let advance = char_box(*ch, EM, EM).0;
                (Kind::Char(*ch), advance, 0.0, class_ends(&[*ch]))
            }
            Token::Rotated(text) => {
                let ends = class_ends(&text.chars().collect::<Vec<_>>());
                let kind = Kind::Run {
                    text: text.clone(),
                    scale: 1.0,
                };
                (kind, EM / 2.0 * text.len() as f32, 0.0, ends)
            }
            Token::Ruby { base, ruby } => {
                let (advance, _, ruby_at, overhang) = place_ruby(&vec![EM; base.len()], ruby, EM);
                let ends = class_ends(base);
                let (base, ruby) = (base.clone(), ruby.clone());
                let kind = Kind::Ruby {
                    base,
                    ruby,
                    ruby_at,
                };
                (kind, advance, overhang, ends)
            }
            _ => return None,
        };
        Some(Measured {
            kind,
            advance,
            shift: 0.0,
            base_extent: EM,
            block_extent: EM,
            overhang,
            first,
            last,
        })
    }

    /// Over bases of 10 a character, ruby is 5: worked out by hand.
    #[test]
    fn ruby_is_centered_on_its_base() {
        let placed = |base: usize, ruby: usize| {
            let (advance, shift, at, overhang) =
                place_ruby(&vec![10.0; base], &vec!['か'; ruby], 10.0);
            (advance, shift, at, overhang)
        };
        // As many as the base has: one over the middle of each.
        assert_eq!(placed(2, 2), (20.0, 0.0, vec![2.5, 12.5], 0.0));
        assert_eq!(placed(1, 1), (10.0, 0.0, vec![2.5], 0.0));
        // Fewer: spread, with half the space between two before the first and after the last.
        assert_eq!(placed(3, 2), (30.0, 0.0, vec![5.0, 20.0], 0.0));
        assert_eq!(placed(3, 1), (30.0, 0.0, vec![12.5], 0.0));
        // More: over what stands beside it by a quarter em, and past that the base makes room.
        assert_eq!(placed(1, 3), (10.0, 0.0, vec![-2.5, 2.5, 7.5], 2.5));
        assert_eq!(
            placed(1, 5),
            (20.0, 5.0, vec![-2.5, 2.5, 7.5, 12.5, 17.5], 2.5)
        );
    }

    fn token() -> impl Strategy<Value = Token> {
        let chars = |of: &str| proptest::sample::select(of.chars().collect::<Vec<_>>());
        let some = |of: &str, n| proptest::collection::vec(chars(of), n);
        prop_oneof![
            8 => chars("あ漢々ゝーっ、。「」『』・！…―A1　").prop_map(Token::Char),
            1 => some("abc", 2..6_usize).prop_map(|w| Token::Rotated(w.into_iter().collect())),
            1 => (some("漢字", 1..3_usize), some("かなを", 1..6_usize))
                .prop_map(|(base, ruby)| Token::Ruby { base, ruby }),
            1 => Just(Token::NewLine),
        ]
    }

    /// The items of a line, and those after it up to the end of the paragraph.
    fn rest_from(line: &[Placed], after: &[Token]) -> Vec<Measured> {
        let line = line.iter().map(|p| p.measured.clone());
        line.chain(after.iter().map_while(measure)).collect()
    }

    fn written(kind: &Kind) -> String {
        match kind {
            Kind::Char(ch) => ch.to_string(),
            Kind::Run { text, .. } | Kind::Tcy(text) => text.clone(),
            Kind::Ruby { base, ruby, .. } => base.iter().chain(ruby).collect(),
            Kind::Kenten { .. } => unreachable!(),
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(4096))]

        #[test]
        fn any_text_keeps_them(
            tokens in proptest::collection::vec(token(), 0..60),
            ems in 3_u8..16,
        ) {
            let length = f32::from(ems) * EM;
            let lines = break_lines(&tokens, length, EM, measure);

            // Nothing is lost, doubled or moved.
            let set: String = lines.iter().flatten().map(|p| written(&p.measured.kind)).collect();
            let given: String =
                tokens.iter().filter_map(measure).map(|m| written(&m.kind)).collect();
            prop_assert_eq!(set, given);

            // Where each line stands in the text, and what comes after it.
            let mut rest = tokens.as_slice();
            for line in &lines {
                let after = &rest[line.len()..];
                let ends = matches!(after.first(), None | Some(Token::NewLine));
                rest = after.get(usize::from(ends)..).unwrap_or_default();

                for pair in line.windows(2) {
                    let end = pair[0].inline_offset + pair[0].measured.advance;
                    prop_assert!(pair[1].inline_offset > end - 0.01, "{pair:?} lie on each other");
                }
                if line.len() > 1 {
                    prop_assert!(line_end(line) < length + 0.05, "{line:?} is too long");
                }
                if ends {
                    continue;
                }
                prop_assert!(!line.is_empty(), "a line with nothing on it goes on");
                // How many items fit, with the space between them and with all of it taken away.
                let ahead: Vec<Measured> = rest_from(line, after);
                let fits = |spaces: f32| {
                    let ends = ahead.iter().enumerate().scan(0.0, |end, (i, item)| {
                        let before = i.checked_sub(1).map(|i| &ahead[i]);
                        *end += item.advance
                            + before.map_or(0.0, |it| space(it, item, EM).mul_add(spaces, apart(it, item)));
                        Some(*end)
                    });
                    ends.take_while(|end| *end < length + 0.01).count()
                };
                let parts = |n: usize| {
                    let next = ahead.get(n);
                    next.is_none_or(|next| may_part(ahead[n - 1].last, next.first))
                };
                for longer in line.len() + 1..=fits(1.0) {
                    prop_assert!(!parts(longer), "{line:?} could have been longer");
                }
                if !parts(line.len()) {
                    for shorter in fits(0.0).saturating_sub(3).max(1)..line.len() {
                        prop_assert!(!parts(shorter), "{line:?} had a better place to end");
                    }
                }
                // It reaches the end wherever it may be stretched.
                let gives = line
                    .windows(2)
                    .any(|w| can_expand(w[0].measured.last, w[1].measured.first));
                if gives {
                    prop_assert!((line_end(line) - length).abs() < 0.05, "{line:?} is short");
                }
            }
        }
    }
}
