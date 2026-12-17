use serde::Deserialize;
use tategaki_core::{extract_ruby, parse_inline, Inline, Seg};

#[derive(Deserialize)]
struct Vectors {
    inline: Vec<InlineCase>,
    ruby: Vec<RubyCase>,
}

#[derive(Deserialize)]
struct InlineCase {
    input: String,
    elements: Vec<serde_json::Value>,
}

#[derive(Deserialize)]
struct RubyCase {
    name: String,
    segments: Vec<Seg>,
    elements: Vec<serde_json::Value>,
}

fn elements_json(elements: &[Inline]) -> Vec<serde_json::Value> {
    elements
        .iter()
        .map(|element| serde_json::to_value(element).expect("serialize inline"))
        .collect()
}

#[test]
fn inline_parser_matches_all_lean_vectors() {
    let raw = include_str!("fixtures/lean_vectors.json");
    let vectors: Vectors = serde_json::from_str(raw).expect("valid fixture");
    assert_eq!(vectors.inline.len(), 11);

    for case in &vectors.inline {
        let actual = elements_json(&parse_inline(&case.input));
        assert_eq!(
            actual, case.elements,
            "inline vector mismatch for input {:?}",
            case.input
        );
    }
}

#[test]
fn ruby_extractor_matches_all_lean_vectors() {
    let raw = include_str!("fixtures/lean_vectors.json");
    let vectors: Vectors = serde_json::from_str(raw).expect("valid fixture");
    assert_eq!(vectors.ruby.len(), 6);

    for case in &vectors.ruby {
        let actual = elements_json(&extract_ruby(&case.segments));
        assert_eq!(
            actual, case.elements,
            "ruby vector mismatch for case {:?}",
            case.name
        );
    }
}

#[test]
fn inline_render_preserves_input_for_unparsed_cases() {
    for input in [
        "ただの文",
        "a｜b",
        "｜《x》",
        "｜x《》",
        "｜x《y",
        "『銀河鉄道の夜』と《注記》",
    ] {
        assert_eq!(parse_inline(input), vec![Inline::Text(input.to_string())]);
    }
}
