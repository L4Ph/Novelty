use tategaki_core::{
    aki, can_break, is_head_prohibited, is_tail_prohibited, plain_text, reading_text, CharClass,
    Inline,
};

const ALL_CLASSES: [CharClass; 30] = [
    CharClass::Cl01,
    CharClass::Cl02,
    CharClass::Cl03,
    CharClass::Cl04,
    CharClass::Cl05,
    CharClass::Cl06,
    CharClass::Cl07,
    CharClass::Cl08,
    CharClass::Cl09,
    CharClass::Cl10,
    CharClass::Cl11,
    CharClass::Cl12,
    CharClass::Cl13,
    CharClass::Cl14,
    CharClass::Cl15,
    CharClass::Cl16,
    CharClass::Cl17,
    CharClass::Cl18,
    CharClass::Cl19,
    CharClass::Cl20,
    CharClass::Cl21,
    CharClass::Cl22,
    CharClass::Cl23,
    CharClass::Cl24,
    CharClass::Cl25,
    CharClass::Cl26,
    CharClass::Cl27,
    CharClass::Cl28,
    CharClass::Cl29,
    CharClass::Cl30,
];

#[test]
fn no_break_after_opening() {
    for after in ALL_CLASSES {
        assert!(!can_break(CharClass::Cl01, after));
    }
}

#[test]
fn no_break_before_closing_period_comma() {
    for before in ALL_CLASSES {
        assert!(!can_break(before, CharClass::Cl02));
        assert!(!can_break(before, CharClass::Cl06));
        assert!(!can_break(before, CharClass::Cl07));
    }
}

#[test]
fn inseparable_classes_cannot_break() {
    assert!(!can_break(CharClass::Cl08, CharClass::Cl08));
    assert!(!can_break(CharClass::Cl24, CharClass::Cl13));
    assert!(!can_break(CharClass::Cl27, CharClass::Cl27));
    assert!(!can_break(CharClass::Cl30, CharClass::Cl30));
}

#[test]
fn head_and_tail_prohibition_match_jlreq() {
    for class in ALL_CLASSES {
        let head = matches!(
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
        );
        let tail = matches!(class, CharClass::Cl01 | CharClass::Cl28);
        assert_eq!(is_head_prohibited(class), head, "head {class:?}");
        assert_eq!(is_tail_prohibited(class), tail, "tail {class:?}");
    }
}

#[test]
fn aki_defaults_and_bounds() {
    for before in ALL_CLASSES {
        assert_eq!(aki(CharClass::Cl01, before), 0);
        assert_eq!(aki(before, CharClass::Cl02), 0);
        for after in ALL_CLASSES {
            assert!(aki(before, after) <= 4, "{before:?} {after:?}");
        }
    }
    assert_eq!(aki(CharClass::Cl15, CharClass::Cl01), 4);
    assert_eq!(aki(CharClass::Cl02, CharClass::Cl19), 4);
    assert_eq!(aki(CharClass::Cl15, CharClass::Cl05), 2);
    assert_eq!(aki(CharClass::Cl05, CharClass::Cl15), 2);
    assert_eq!(aki(CharClass::Cl15, CharClass::Cl27), 2);
    assert_eq!(aki(CharClass::Cl27, CharClass::Cl15), 2);
    assert_eq!(aki(CharClass::Cl15, CharClass::Cl16), 0);
}

#[test]
fn breaks_are_allowed_by_default() {
    assert!(can_break(CharClass::Cl15, CharClass::Cl16));
    assert!(can_break(CharClass::Cl19, CharClass::Cl19));
    assert!(can_break(CharClass::Cl08, CharClass::Cl15));
    assert!(!can_break(CharClass::Cl30, CharClass::Cl30));
}

#[test]
fn aki_remaining_branches() {
    assert_eq!(aki(CharClass::Cl06, CharClass::Cl19), 0);
    assert_eq!(aki(CharClass::Cl07, CharClass::Cl19), 4);
    assert_eq!(aki(CharClass::Cl12, CharClass::Cl19), 4);
    assert_eq!(aki(CharClass::Cl19, CharClass::Cl13), 4);
    assert_eq!(aki(CharClass::Cl24, CharClass::Cl25), 0);
}

#[test]
fn plain_and_reading_text_match_lean_helpers() {
    let elements = vec![
        Inline::Text("吾輩は".to_string()),
        Inline::Ruby {
            base: "猫".to_string(),
            ruby: "ねこ".to_string(),
        },
        Inline::Text("である。".to_string()),
    ];
    assert_eq!(plain_text(&elements), "吾輩は猫である。");
    assert_eq!(reading_text(&elements), "ねこ");
}

#[test]
fn classifies_representative_characters() {
    assert_eq!(CharClass::of('「'), CharClass::Cl01);
    assert_eq!(CharClass::of('」'), CharClass::Cl02);
    assert_eq!(CharClass::of('。'), CharClass::Cl06);
    assert_eq!(CharClass::of('、'), CharClass::Cl07);
    assert_eq!(CharClass::of('・'), CharClass::Cl05);
    assert_eq!(CharClass::of('あ'), CharClass::Cl15);
    assert_eq!(CharClass::of('ア'), CharClass::Cl16);
    assert_eq!(CharClass::of('漢'), CharClass::Cl19);
    assert_eq!(CharClass::of('0'), CharClass::Cl24);
    assert_eq!(CharClass::of('１'), CharClass::Cl24);
    assert_eq!(CharClass::of('A'), CharClass::Cl27);
    assert_eq!(CharClass::of(' '), CharClass::Cl26);
}
