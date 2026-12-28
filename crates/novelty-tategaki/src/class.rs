//! JLREQ character classes, line-break prohibitions and spacing.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Cls {
    Opening,
    Closing,
    Comma,
    Period,
    MiddleDot,
    Sutegana,
    Kana,
    Kanji,
    Latin,
    Digit,
    Space,
    Dividing,
    Prolonged,
    Others,
}

pub(crate) fn class_of_char(ch: char) -> Cls {
    if "「（【『［｛〈《〔〖‘“([{<︵﹇︷﹁﹃︻︿︽".contains(ch) {
        return Cls::Opening;
    }
    if "」）】』］｝〉》〕〗’”)]}>︶﹈︸﹂﹄︼︾﹀".contains(ch) {
        return Cls::Closing;
    }
    if "、，,︑︐".contains(ch) {
        return Cls::Comma;
    }
    if "。．.︒﹒".contains(ch) {
        return Cls::Period;
    }
    if "・･：；:;｜︓︔".contains(ch) {
        return Cls::MiddleDot;
    }
    if "ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶㇰㇱㇲㇳㇴㇵㇶㇷㇸㇹㇺㇻㇼㇽㇾㇿｧｨｩｪｫｯｬｭｮ"
        .contains(ch)
    {
        return Cls::Sutegana;
    }
    let code = ch as u32;
    if "ー丨︱〜～".contains(ch) {
        return Cls::Prolonged;
    }
    if "！？!?︕︖".contains(ch) {
        return Cls::Dividing;
    }
    if ch.is_ascii_digit() {
        return Cls::Digit;
    }
    if (0x3041..=0x309F).contains(&code)
        || (0x30A1..=0x30FF).contains(&code)
        || (0xFF66..=0xFF9F).contains(&code)
    {
        return Cls::Kana;
    }
    if (0x3400..=0x4DBF).contains(&code)
        || (0x4E00..=0x9FFF).contains(&code)
        || (0xF900..=0xFAFF).contains(&code)
    {
        return Cls::Kanji;
    }
    if ch.is_ascii_alphabetic()
        || (0xFF21..=0xFF3A).contains(&code)
        || (0xFF41..=0xFF5A).contains(&code)
        || (0xC0..=0x24F).contains(&code)
    {
        return Cls::Latin;
    }
    if code == 0x20 || code == 0x3000 {
        return Cls::Space;
    }
    Cls::Others
}

pub(crate) const fn is_head_prohibited(cls: Cls) -> bool {
    matches!(
        cls,
        Cls::Closing
            | Cls::Comma
            | Cls::Period
            | Cls::MiddleDot
            | Cls::Sutegana
            | Cls::Dividing
            | Cls::Prolonged
    )
}

pub(crate) fn is_tail_prohibited(cls: Cls) -> bool {
    cls == Cls::Opening
}

pub(crate) const fn is_closing_punctuation(cls: Cls) -> bool {
    matches!(cls, Cls::Closing | Cls::Comma | Cls::Period)
}

pub(crate) const fn is_cjk_like(cls: Cls) -> bool {
    matches!(
        cls,
        Cls::Kana | Cls::Kanji | Cls::Sutegana | Cls::Prolonged | Cls::Space
    )
}

pub(crate) fn aki(previous: Cls, next: Cls) -> f32 {
    if previous == Cls::Opening || next == Cls::Closing {
        return 0.0;
    }
    if is_closing_punctuation(previous) {
        if is_closing_punctuation(next) {
            return 0.0;
        }
        return if next == Cls::MiddleDot { 0.25 } else { 0.5 };
    }
    if previous == Cls::MiddleDot || next == Cls::MiddleDot {
        return 0.25;
    }
    if next == Cls::Opening {
        return 0.5;
    }
    if is_cjk_like(previous) != is_cjk_like(next) && (previous == Cls::Latin || next == Cls::Latin)
    {
        return 0.25;
    }
    0.0
}

pub(crate) fn can_expand(previous: Cls, next: Cls) -> bool {
    if previous == Cls::Opening || next == Cls::Closing {
        return false;
    }
    if previous == Cls::Latin && next == Cls::Latin {
        return false;
    }
    if previous == Cls::Digit && next == Cls::Digit {
        return false;
    }
    true
}
