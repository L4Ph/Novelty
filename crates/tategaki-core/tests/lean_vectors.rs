//! Differential conformance against the Lean spec (`lake exe vectors`).

use serde_json::{Value, json};
use tategaki_core::class::{CharClass, aki, can_break, is_head_prohibited, is_tail_prohibited};
use tategaki_core::inline::{Inline, Seg, extract_ruby, parse_inline, render_inline};

fn inline_json(list: &[Inline]) -> Vec<Value> {
    list.iter()
        .map(|i| match i {
            Inline::Text(t) => json!({ "type": "text", "text": t }),
            Inline::Ruby { base, ruby } => json!({ "type": "ruby", "base": base, "ruby": ruby }),
            Inline::Kenten { base, mark } => {
                json!({ "type": "kenten", "base": base, "mark": mark })
            }
        })
        .collect()
}

#[test]
fn inline_cases_match_lean_vectors() {
    let raw = include_str!("fixtures/lean_vectors.json");
    let vectors: Value = serde_json::from_str(raw).unwrap();
    let cases = vectors["inline"].as_array().unwrap();
    assert!(!cases.is_empty());
    for case in cases {
        let input = case["input"].as_str().unwrap();
        let expected = case["elements"].as_array().unwrap().clone();
        let parsed = parse_inline(input);
        assert_eq!(inline_json(&parsed), expected, "input: {input}");
        // parse_render: the surface syntax round-trips, so nothing is lost.
        assert_eq!(render_inline(&parsed), input);
    }
}

#[test]
fn ruby_cases_match_lean_vectors() {
    let raw = include_str!("fixtures/lean_vectors.json");
    let vectors: Value = serde_json::from_str(raw).unwrap();
    let cases = vectors["ruby"].as_array().unwrap();
    assert!(!cases.is_empty());
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let segs: Vec<Seg> = case["segments"]
            .as_array()
            .unwrap()
            .iter()
            .map(|s| match s["kind"].as_str().unwrap() {
                "text" => Seg::Text(s["text"].as_str().unwrap().to_string()),
                "rbOpen" => Seg::RbOpen,
                "rbClose" => Seg::RbClose,
                "rtOpen" => Seg::RtOpen,
                "rtClose" => Seg::RtClose,
                other => panic!("unknown seg kind {other}"),
            })
            .collect();
        let expected = case["elements"].as_array().unwrap().clone();
        assert_eq!(inline_json(&extract_ruby(&segs)), expected, "case: {name}");
    }
}

#[test]
fn ruby_plain_text_never_drops_the_base() {
    // extractRuby_plain / extractRuby_reading from App.Ruby.
    let segs = vec![
        Seg::Text("a".into()),
        Seg::RtOpen,
        Seg::Text("x".into()),
        Seg::RtClose,
        Seg::Text("b".into()),
    ];
    let extracted = extract_ruby(&segs);
    let plain: String = extracted
        .iter()
        .map(|i| match i {
            Inline::Text(t) => t.clone(),
            Inline::Ruby { base, .. } | Inline::Kenten { base, .. } => base.clone(),
        })
        .collect();
    let reading: String = extracted
        .iter()
        .filter_map(|i| match i {
            Inline::Ruby { ruby, .. } => Some(ruby.clone()),
            Inline::Text(_) | Inline::Kenten { .. } => None,
        })
        .collect();
    assert_eq!(plain, "ab");
    assert_eq!(reading, "x");
}

#[test]
fn class_rules_hold_for_every_pair() {
    // Theorems in Jlreq/Class: no_break_after_opening,
    // no_break_before_closing/period/comma, aki_le_half, aki_after_opening,
    // aki_before_closing.
    for before in CharClass::ALL {
        assert!(!can_break(CharClass::Cl01, before));
        assert!(!can_break(before, CharClass::Cl02));
        assert!(!can_break(before, CharClass::Cl06));
        assert!(!can_break(before, CharClass::Cl07));
        assert_eq!(aki(CharClass::Cl01, before), 0);
        assert_eq!(aki(before, CharClass::Cl02), 0);
        for after in CharClass::ALL {
            assert!(aki(before, after) <= 4);
        }
        assert!(
            !(is_head_prohibited(before) && is_tail_prohibited(before)),
            "class {before:?} cannot be both head and tail prohibited"
        );
    }
}
