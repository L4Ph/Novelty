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
    Repeat,
    Inseparable,
    Others,
}

pub(crate) fn class_of_char(ch: char) -> Cls {
    if "「（【『［｛〈《〔〖〘｟⦅«‘“〝｢([{<︵﹇︷﹁﹃︻︗︿︽".contains(ch)
    {
        return Cls::Opening;
    }
    if "」）】』］｝〉》〕〗〙｠⦆»’”〟｣)]}>︶﹈︸﹂﹄︼︘︾﹀".contains(ch)
    {
        return Cls::Closing;
    }
    if "、，､,︑︐".contains(ch) {
        return Cls::Comma;
    }
    if "。．｡.︒﹒".contains(ch) {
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
    if "ーｰ〜～゠‐–".contains(ch) {
        return Cls::Prolonged;
    }
    if "々〻ゝゞヽヾ".contains(ch) {
        return Cls::Repeat;
    }
    // The box-drawing line and what a column draws for a dash are dashes too.
    if "…‥—―─︙︰︱丨〳〴〵".contains(ch) {
        return Cls::Inseparable;
    }
    if "！？‼⁇⁈⁉!?︕︖".contains(ch) {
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

// Below, a rule tells two classes apart by nothing but `matches!`: Anneal proves these functions of
// `verify/`, and knows neither references nor fractions.

/// What must not start a line.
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
            | Cls::Repeat
    )
}

/// What must not end a line.
pub(crate) const fn is_tail_prohibited(cls: Cls) -> bool {
    matches!(cls, Cls::Opening)
}

const fn is_held_together(previous: Cls, next: Cls) -> bool {
    matches!(previous, Cls::Inseparable) && matches!(next, Cls::Inseparable)
}

/// Whether a line may end between the two.
pub(crate) const fn may_part(previous: Cls, next: Cls) -> bool {
    !is_tail_prohibited(previous) && !is_head_prohibited(next) && !is_held_together(previous, next)
}

/// The same where nothing else is left: JLREQ 3.1.7 lets these three start a line after all.
pub(crate) const fn may_part_at_need(previous: Cls, next: Cls) -> bool {
    may_part(previous, next)
        || !is_tail_prohibited(previous)
            && matches!(next, Cls::Sutegana | Cls::Prolonged | Cls::Repeat)
}

const fn is_closing_punctuation(cls: Cls) -> bool {
    matches!(cls, Cls::Closing | Cls::Comma | Cls::Period)
}

const fn is_cjk_like(cls: Cls) -> bool {
    matches!(
        cls,
        Cls::Kana | Cls::Kanji | Cls::Sutegana | Cls::Prolonged | Cls::Repeat | Cls::Space
    )
}

/// The space between the two, in eighths of an em.
pub(crate) const fn aki(previous: Cls, next: Cls) -> u8 {
    if matches!(previous, Cls::Opening) || matches!(next, Cls::Closing) {
        return 0;
    }
    if is_closing_punctuation(previous) {
        if is_closing_punctuation(next) {
            return 0;
        }
        return if matches!(next, Cls::MiddleDot) { 2 } else { 4 };
    }
    if matches!(previous, Cls::MiddleDot) || matches!(next, Cls::MiddleDot) {
        return 2;
    }
    if matches!(next, Cls::Opening) {
        return 4;
    }
    if (is_cjk_like(previous) && matches!(next, Cls::Latin))
        || (matches!(previous, Cls::Latin) && is_cjk_like(next))
    {
        return 2;
    }
    0
}

/// Whether a line may be stretched between the two.
pub(crate) const fn can_expand(previous: Cls, next: Cls) -> bool {
    !(matches!(previous, Cls::Opening)
        || matches!(next, Cls::Closing)
        || (matches!(previous, Cls::Latin) && matches!(next, Cls::Latin))
        || (matches!(previous, Cls::Digit) && matches!(next, Cls::Digit))
        || is_held_together(previous, next))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tategaki::glyph::glyph_map;
    use Cls::{
        Closing, Comma, Digit, Dividing, Inseparable, Kana, Kanji, Latin, MiddleDot, Opening,
        Others, Period, Prolonged, Repeat, Space, Sutegana,
    };
    use serde_json::Value;

    const ALL: [Cls; 16] = [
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
        Repeat,
        Inseparable,
        Others,
    ];

    fn vectors() -> Value {
        serde_json::from_str(include_str!("../../../../lean/vectors.json")).unwrap()
    }

    fn named(name: &Value) -> Cls {
        let name = match name.as_str().unwrap() {
            "Repeated" => "Repeat",
            name => name,
        };
        ALL.into_iter()
            .find(|cls| format!("{cls:?}") == name)
            .unwrap()
    }

    /// A character as it may stand in a text: itself, its full-width form, and either as a column
    /// draws it.
    fn forms(ch: char) -> Vec<char> {
        let wide = matches!(ch, '!'..='~').then(|| char::from_u32(ch as u32 + 0xFEE0).unwrap());
        let mut forms = vec![ch];
        forms.extend(wide);
        let columns: Vec<char> = forms.iter().map(|ch| glyph_map(*ch)).collect();
        forms.extend(columns);
        forms
    }

    /// Every character there is: those JLREQ lists are of the kind it says, and no other is taken
    /// for a mark but the few named here.
    #[test]
    fn every_character_is_of_the_kind_jlreq_says() {
        let listed: Vec<(Cls, Vec<char>)> = vectors()["class"]["kinds"]
            .as_array()
            .unwrap()
            .iter()
            .map(|kind| {
                (
                    named(&kind["kind"]),
                    kind["chars"].as_str().unwrap().chars().collect(),
                )
            })
            .collect();
        let wrong: Vec<String> = listed
            .iter()
            .flat_map(|(cls, chars)| chars.iter().flat_map(|ch| forms(*ch)).map(|ch| (*cls, ch)))
            // A hyphen and a dash are one line in a column, and it is a dash that novels are full of.
            .filter(|(cls, ch)| class_of_char(*ch) != *cls && *ch != '丨')
            .map(|(cls, ch)| format!("{ch} is {:?}, not {cls:?}", class_of_char(ch)))
            .collect();
        assert_eq!(wrong, Vec::<String>::new());

        let marks = |cls| is_head_prohibited(cls) || matches!(cls, Opening | Inseparable);
        let more: String = ('\0'..=char::MAX)
            .filter(|ch| {
                let cls = class_of_char(*ch);
                let known = listed.iter().any(|(other, chars)| {
                    *other == cls && chars.iter().any(|it| forms(*it).contains(ch))
                });
                marks(cls) && !known
            })
            .collect();
        // What novels write for them, and the half-width forms.
        assert_eq!(more, "<>―─丨︿﹀｜～｟｠｡｢｣､･ｧｨｩｪｫｬｭｮｯｰ");
    }

    /// Those that are told by where they stand in Unicode: the ends of each range, and what is next
    /// to them.
    #[test]
    fn letters_and_kanji_are_told_by_their_ranges() {
        for (cls, chars) in [
            (Kana, "ゔゟヷヿｦｱﾟ"),
            (Kanji, "㐀䶿一鿿豈\u{FAFF}"),
            (Latin, "AZazＡＺａｚÀɏ"),
            (Digit, "0９9"),
            (Space, " 　"),
            (Others, "\u{33FF}䷀䷿\u{A000}\u{F8FF}ﬀ＠［`｀¿ɐ/§"),
        ] {
            for ch in chars.chars() {
                let of = class_of_char(ch);
                // Full-width digits are set like kanji; a full-width bracket is a bracket.
                let expected = match ch {
                    '９' => Others,
                    '［' => Opening,
                    _ => cls,
                };
                assert_eq!(of, expected, "{ch} {:x}", ch as u32);
            }
        }
    }

    /// `lean/Jlreq/Class.lean` proves things of these rules, and writes every case of them out.
    #[test]
    fn every_kind_and_every_pair_is_as_lean_has_it() {
        let vectors = vectors();
        let kinds = vectors["class"]["kinds"].as_array().unwrap();
        assert_eq!(kinds.len(), ALL.len());
        for case in kinds {
            let cls = named(&case["kind"]);
            assert_eq!(
                case["head"],
                is_head_prohibited(cls),
                "{cls:?} starts a line"
            );
            assert_eq!(case["tail"], is_tail_prohibited(cls), "{cls:?} ends a line");
        }
        let pairs = vectors["class"]["pairs"].as_array().unwrap();
        assert_eq!(pairs.len(), ALL.len() * ALL.len());
        for case in pairs {
            let (before, after) = (named(&case["before"]), named(&case["after"]));
            let pair = format!("{before:?} {after:?}");
            assert_eq!(case["aki"], aki(before, after), "{pair}");
            assert_eq!(case["expand"], can_expand(before, after), "{pair}");
            assert_eq!(case["part"], may_part(before, after), "{pair}");
            assert_eq!(case["need"], may_part_at_need(before, after), "{pair}");
        }
    }
}
