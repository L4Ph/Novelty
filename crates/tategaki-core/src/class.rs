//! JLREQ character classes, kinsoku rules and default spacing, mirroring
//! `lean/Jlreq/Class.lean`.
//!
//! The rules are the Lean spec verbatim. The character-to-class table is the
//! reconstructed Appendix A list from `docs/research/jlreq-classes-and-spacing.md`;
//! Appendix B–E matrices are not transcribed yet.

/// JLREQ Appendix A character classes, cl-01 … cl-30.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum CharClass {
    Cl01, // 始め括弧類
    Cl02, // 終わり括弧類
    Cl03, // ハイフン類
    Cl04, // 区切り約物
    Cl05, // 中点類
    Cl06, // 句点類
    Cl07, // 読点類
    Cl08, // 分離禁止文字
    Cl09, // 繰返し記号
    Cl10, // 長音記号
    Cl11, // 小書きの仮名
    Cl12, // 前置省略記号
    Cl13, // 後置省略記号
    Cl14, // 和字間隔
    Cl15, // 平仮名
    Cl16, // 片仮名
    Cl17, // 等号類
    Cl18, // 演算記号
    Cl19, // 漢字等
    Cl20, // 合印中の文字
    Cl21, // 親文字群中の文字（添え字付き）
    Cl22, // 親文字群中の文字（熟語ルビ以外のルビ付き）
    Cl23, // 親文字群中の文字（熟語ルビ付き）
    Cl24, // 連数字中の文字
    Cl25, // 単位記号中の文字
    Cl26, // 欧文間隔
    Cl27, // 欧文用文字
    Cl28, // 和文用区切り記号
    Cl29, // 行頭禁則和字
    Cl30, // 縦中横
}

impl CharClass {
    pub const ALL: [Self; 30] = [
        Self::Cl01,
        Self::Cl02,
        Self::Cl03,
        Self::Cl04,
        Self::Cl05,
        Self::Cl06,
        Self::Cl07,
        Self::Cl08,
        Self::Cl09,
        Self::Cl10,
        Self::Cl11,
        Self::Cl12,
        Self::Cl13,
        Self::Cl14,
        Self::Cl15,
        Self::Cl16,
        Self::Cl17,
        Self::Cl18,
        Self::Cl19,
        Self::Cl20,
        Self::Cl21,
        Self::Cl22,
        Self::Cl23,
        Self::Cl24,
        Self::Cl25,
        Self::Cl26,
        Self::Cl27,
        Self::Cl28,
        Self::Cl29,
        Self::Cl30,
    ];
}

/// JLREQ §3.1.7: classes that must not start a line.
#[must_use]
pub const fn is_head_prohibited(c: CharClass) -> bool {
    matches!(
        c,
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
#[must_use]
pub const fn is_tail_prohibited(c: CharClass) -> bool {
    matches!(c, CharClass::Cl01 | CharClass::Cl28)
}

/// JLREQ §3.1.10: default split prohibition (level 4, no relaxation).
#[must_use]
pub fn can_break(before: CharClass, after: CharClass) -> bool {
    use CharClass::{Cl01, Cl02, Cl06, Cl07, Cl08, Cl13, Cl24, Cl27, Cl30};
    let prohibited = before == Cl01
        || matches!(after, Cl02 | Cl06 | Cl07)
        || (before == Cl08 && after == Cl08)
        || (before == Cl24 && after == Cl13)
        || (before == Cl27 && after == Cl27)
        || (before == Cl30 && after == Cl30);
    !prohibited
}

const fn is_cjk(c: CharClass) -> bool {
    matches!(c, CharClass::Cl15 | CharClass::Cl16 | CharClass::Cl19)
}

const fn is_latin(c: CharClass) -> bool {
    matches!(c, CharClass::Cl24 | CharClass::Cl25 | CharClass::Cl27)
}

/// Default inter-character space in eighths of an em.
///
/// Mirrors `Jlreq.Class.aki`. The Lean rule for `before = .cl06` returns 4 only
/// when `after = .cl01`, which an earlier branch already answers, so every
/// cl-06 boundary lands on the default 0 here.
#[must_use]
pub fn aki(before: CharClass, after: CharClass) -> u8 {
    use CharClass::{Cl01, Cl02, Cl05, Cl07, Cl12, Cl13};
    if before == Cl01 || after == Cl02 {
        0
    } else if after == Cl01 || before == Cl02 {
        4
    } else if before == Cl05 || after == Cl05 {
        2
    } else if before == Cl07 || before == Cl12 || after == Cl12 || before == Cl13 || after == Cl13 {
        4
    } else if (is_cjk(before) && is_latin(after)) || (is_latin(before) && is_cjk(after)) {
        2
    } else {
        0
    }
}

// JLREQ Appendix A character tables (reconstructed from the research note).
const OPENING: &str = "‘“（〔［｛〈《「『【｟〘〖«〝︵﹇︷﹁﹃︻︿︽([{<";
const CLOSING: &str = "’”〕］｝〉》」』】｠〙〗»〟︶﹈︸﹂﹄︼︾﹀)]}>";
const HYPHEN: &str = "‐〜゠–";
const DIVIDING: &str = "！？‼⁇⁈⁉!?︕︖";
const MIDDLE_DOT: &str = "・：；･｜︓︔:;";
const PERIOD: &str = "。．︒﹒.";
const COMMA: &str = "、，︑︐,";
const INSEPARABLE: &str = "—…‥〳〴〵―";
const ITERATION: &str = "ヽヾゝゞ々〻";
const PROLONGED: &str = "ー丨";
const SUTEGANA: &str = "ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ\
    ㇰㇱㇲㇳㇴㇵㇶㇷㇸㇹㇺㇻㇼㇽㇾㇿｧｨｩｪｫｯｬｭｮ";
const PREFIX_ABBREV: &str = "￥＄￡＃€№";
const SUFFIX_ABBREV: &str = "°′″℃￠％‰㏋ℓ㌃㌍㌔㌘㌢㌣㌦㌧㌫㌶㌻㍉㍊㍍㍑㍗㎎㎏㎜㎝㎞㎡㏄";
const EQUALS: &str = "＝≠≦≧≒≡∝∽≪≫∞∴∵∈∋⊆⊇⊂⊃∪∩∧∨¬∀∃≤≥";
const OPERATOR: &str = "＋－×÷±∓";

/// Classify one character. Checked in JLREQ Appendix A order; characters not
/// listed in the transcribed tables fall back to `Cl19` (漢字等).
#[must_use]
pub fn class_of(ch: char) -> CharClass {
    use CharClass::{
        Cl01, Cl02, Cl03, Cl04, Cl05, Cl06, Cl07, Cl08, Cl09, Cl10, Cl11, Cl12, Cl13, Cl14, Cl15,
        Cl16, Cl17, Cl18, Cl19, Cl24, Cl27,
    };
    let code = ch as u32;
    if OPENING.contains(ch) {
        Cl01
    } else if CLOSING.contains(ch) {
        Cl02
    } else if HYPHEN.contains(ch) {
        Cl03
    } else if DIVIDING.contains(ch) {
        Cl04
    } else if MIDDLE_DOT.contains(ch) {
        Cl05
    } else if PERIOD.contains(ch) {
        Cl06
    } else if COMMA.contains(ch) {
        Cl07
    } else if INSEPARABLE.contains(ch) {
        Cl08
    } else if ITERATION.contains(ch) {
        Cl09
    } else if PROLONGED.contains(ch) {
        Cl10
    } else if SUTEGANA.contains(ch) {
        Cl11
    } else if PREFIX_ABBREV.contains(ch) {
        Cl12
    } else if SUFFIX_ABBREV.contains(ch) {
        Cl13
    } else if code == 0x3000 || code == 0x20 {
        Cl14
    } else if (0x3041..=0x309F).contains(&code) {
        Cl15
    } else if (0x30A1..=0x30FF).contains(&code)
        || (0xFF66..=0xFF9F).contains(&code)
        || (0x31F0..=0x31FF).contains(&code)
    {
        Cl16
    } else if EQUALS.contains(ch) {
        Cl17
    } else if OPERATOR.contains(ch) {
        Cl18
    } else if (0x30..=0x39).contains(&code) {
        Cl24
    } else if (0x41..=0x5A).contains(&code)
        || (0x61..=0x7A).contains(&code)
        || (0xFF21..=0xFF3A).contains(&code)
        || (0xFF41..=0xFF5A).contains(&code)
        || (0xC0..=0x24F).contains(&code)
    {
        Cl27
    } else {
        Cl19
    }
}
