//! Vertical glyph substitution and glyph metrics.

pub(crate) fn glyph_map(ch: char) -> char {
    match ch {
        ' ' => '　',
        '↑' => '→',
        '↓' => '←',
        '←' => '↑',
        '→' => '↓',
        '。' => '︒',
        '、' => '︑',
        ',' => '︐',
        '､' => '︑',
        '.' => '﹒',
        '!' => '︕',
        '?' => '︖',
        'ー' | '─' | '-' | 'ｰ' | '_' | '−' | '－' | '—' | '―' | '–' | '‐' | '〜' | '～' => {
            '丨'
        }
        '／' => '＼',
        '…' => '︙',
        '‥' => '︰',
        '︙' => '…',
        '：' | ':' => '︓',
        '；' | ';' => '︔',
        '・' | '･' => '｜',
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

pub(crate) fn char_extent(ch: char, em: f32) -> f32 {
    if is_full_width(ch as u32) {
        em
    } else {
        em * 0.5
    }
}

pub(crate) fn horizontal_char_extent(ch: char, em: f32) -> f32 {
    match ch {
        '.' | ',' => em * 0.25,
        c if c.is_ascii_alphanumeric() => em * 0.5,
        c if is_full_width(c as u32) => em,
        _ => em * 0.5,
    }
}
