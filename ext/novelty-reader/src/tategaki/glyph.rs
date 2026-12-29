//! Vertical glyph substitution and the metrics of the reader's font.

use crate::tategaki::class::{Cls, class_of_char};

pub(crate) const fn glyph_map(ch: char) -> char {
    match ch {
        ' ' => '　',
        '↑' => '→',
        '↓' => '←',
        '←' => '↑',
        '→' => '↓',
        '。' => '︒',
        '、' | '､' => '︑',
        ',' => '︐',
        '.' => '﹒',
        '!' => '︕',
        '?' => '︖',
        '—' | '―' => '︱',
        '─' | '-' | '_' | '−' | '－' | '–' | '‐' => '丨',
        '／' => '＼',
        '…' => '︙',
        '‥' => '︰',
        '︙' => '…',
        '：' | ':' => '︓',
        '；' | ';' => '︔',
        '＝' | '=' => '॥',
        '（' | '(' => '︵',
        '）' | ')' => '︶',
        '［' | '[' => '﹇',
        '］' | ']' => '﹈',
        '｛' | '{' => '︷',
        '｝' | '}' => '︸',
        '＜' | '<' => '︿',
        '＞' | '>' => '﹀',
        '「' | '｢' => '﹁',
        '」' | '｣' => '﹂',
        '『' => '﹃',
        '』' => '﹄',
        '【' => '︻',
        '】' => '︼',
        '〖' => '︗',
        '〗' => '︘',
        '《' => '︽',
        '》' => '︾',
        other => other,
    }
}

pub(crate) fn is_full_width(code: u32) -> bool {
    (0x3000..=0x303F).contains(&code)
        || (0x3041..=0x30FF).contains(&code)
        || (0x3400..=0x4DBF).contains(&code)
        || (0x4E00..=0x9FFF).contains(&code)
        || (0xF900..=0xFAFF).contains(&code)
        || (0xFE10..=0xFE4F).contains(&code)
        || (0xFF01..=0xFF60).contains(&code)
        || (0xFFE0..=0xFFE6).contains(&code)
        || (0x20000..=0x2FFFF).contains(&code)
}

/// Advances of U+0020 to U+007E in `GenEiKoburiMin6-R.ttf`, in 1024ths of an em.
#[rustfmt::skip]
const ASCII: [u16; 95] = [
    340, 314, 375, 580, 570, 957, 798, 193, 369, 369, 490, 589, 312, 346, 312,
    356, 577, 441, 533, 541, 580, 525, 545, 512, 556, 545, 337, 337, 589, 589,
    589, 507, 922, 736, 691, 706, 790, 670, 644, 759, 879, 410, 411, 740, 655,
    1002, 817, 787, 652, 787, 723, 570, 668, 811, 743, 1072, 718, 704, 613, 349,
    356, 349, 589, 568, 438, 565, 631, 541, 631, 562, 394, 573, 670, 332, 308,
    606, 331, 999, 673, 608, 645, 616, 464, 481, 362, 654, 559, 848, 577, 564,
    507, 384, 276, 384, 581,
];

/// The width of a character as the font draws it.
pub(crate) fn char_extent(ch: char, em: f32) -> f32 {
    let units = match ch as u32 {
        code @ 0x20..=0x7E => ASCII[(code - 0x20) as usize],
        0x80..=0x24F => 560,
        0x2018 | 0x2019 => 272,
        0x201C | 0x201D => 446,
        0xFF61..=0xFF9F => 512,
        _ => 1024,
    };
    em * f32::from(units) / 1024.0
}

/// How far a line goes on over a character standing alone, and how far back its glyph is drawn.
/// The brackets, 、。 and ・ take half an em; the other half of their cell is space, which
/// `aki` puts back where there has to be some.
pub(crate) fn char_box(ch: char, whole: f32, em: f32) -> (f32, f32) {
    if !is_full_width(ch as u32) {
        return (whole, 0.0);
    }
    match class_of_char(ch) {
        Cls::Opening => (em * 0.5, em * -0.5),
        Cls::MiddleDot => (em * 0.5, em * -0.25),
        Cls::Closing | Cls::Comma | Cls::Period => (em * 0.5, 0.0),
        _ => (whole, 0.0),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// In an em of 1024 the widths are those of the font, and of the marks that take half a cell.
    #[test]
    fn a_character_is_as_wide_as_the_font_has_it() {
        let wide = |ch| char_extent(ch, 1024.0);
        assert_eq!(
            [
                ' ', 'A', 'a', '~', 'é', 'ɏ', '‘', '’', '“', '”', 'ｱ', '｡', 'ﾟ', 'あ', '漢', '…'
            ]
            .map(wide),
            [
                340.0, 736.0, 565.0, 581.0, 560.0, 560.0, 272.0, 272.0, 446.0, 446.0, 512.0, 512.0,
                512.0, 1024.0, 1024.0, 1024.0
            ]
        );
        // How far the line goes on, and how far back the glyph is drawn.
        let cell = |ch| char_box(ch, 7.0, 10.0);
        for (ch, expected) in [
            ('「', (5.0, -5.0)),
            ('︗', (5.0, -5.0)),
            ('」', (5.0, 0.0)),
            ('、', (5.0, 0.0)),
            ('。', (5.0, 0.0)),
            ('・', (5.0, -2.5)),
            ('あ', (7.0, 0.0)),
            ('(', (7.0, 0.0)), // A bracket of the Latin script is as wide as it is.
        ] {
            assert_eq!(cell(ch), expected, "{ch}");
        }
    }

    #[test]
    fn what_takes_a_whole_cell_is_told_by_its_range() {
        for (yes, chars) in [
            (true, "　〿ぁヿ㐀䶿一鿿豈\u{FAFF}︐﹏！｠￠￦𠀀\u{2FFFF}"),
            (
                false,
                "\u{2FFF}\u{3040}\u{3100}\u{33FF}䷀\u{A000}\u{F8FF}ﬀ\u{FE0F}﹐\u{FF00}｡\u{FFDF}￧\u{1FFFF}\u{30000}",
            ),
        ] {
            for ch in chars.chars() {
                assert_eq!(is_full_width(ch as u32), yes, "{:x}", ch as u32);
            }
        }
    }
}
