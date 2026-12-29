//! How text is broken into columns and rows, and where the characters stand in them.

use novelty_content::Element;
use novelty_tategaki::{Token, layout_horizontal, layout_vertical, parse_text};
use serde_json::Value;

/// What each line of a layout draws, a line being `pitch` along `axis`.
fn lines_of(ops: &Value, axis: &str, pitch: f64) -> Vec<String> {
    let mut lines: Vec<(f64, String)> = Vec::new();
    for op in ops.as_array().unwrap() {
        // A character stands inside its own line, whatever moves it there.
        let line = (op[axis].as_f64().unwrap() / pitch).floor();
        let text = op["text"].as_str().unwrap();
        match lines.last_mut() {
            Some((at, run)) if (*at - line).abs() < 0.5 => run.push_str(text),
            _ => lines.push((line, text.to_owned())),
        }
    }
    lines.into_iter().map(|(_, run)| run).collect()
}

/// Whatever the length, no character is lost, and no line starts with 。 or ends with 「.
#[test]
fn lines_break_where_they_may_and_keep_every_character() {
    let text = "婚約破棄された悪役令嬢ですが、そういう女、前のグループにもいました。\n\
                「えっ！？」と言った。「うそ、でしょう？」\nうわぁぁぁぁぁぁぁぁぁぁぁぁぁぁ。";
    let elements = [Element::Text(text.into())];
    let upright = text.replace('\n', "");
    let columns: String = parse_text(text)
        .iter()
        .filter_map(|t| match t {
            Token::Char(ch) => Some(ch.to_string()),
            Token::Rotated(run) => Some(run.clone()),
            _ => None,
        })
        .collect();
    for count in 3_u8..40 {
        let length = f32::from(count).mul_add(10.0, 5.0);
        let down = serde_json::to_value(layout_vertical(
            &elements, 10.0, 1.5, 400.0, length, true, false,
        ))
        .unwrap();
        let across =
            serde_json::to_value(layout_horizontal(&elements, 10.0, 1.5, length, true)).unwrap();
        for (lines, whole) in [
            (lines_of(&down["pages"][0], "x", 15.0), &columns),
            (lines_of(&across["pages"][0], "y", 15.0), &upright),
        ] {
            assert_eq!(&lines.concat(), whole, "length {count}");
            for line in lines.iter().filter(|_| count > 3) {
                assert!(
                    !line.starts_with(['︒', '︑', '﹂', '︕', '︖', '。', '、', '」', '！', '？']),
                    "length {count}: {line}"
                );
                assert!(!line.ends_with(['﹁', '「']), "length {count}: {line}");
            }
        }
    }
}

/// Where each character of `text` starts along a line of the vertical layout.
fn tops(elements: &[Element]) -> Vec<(String, f64)> {
    let layout = serde_json::to_value(layout_vertical(
        elements, 10.0, 1.5, 400.0, 400.0, true, false,
    ))
    .unwrap();
    layout["pages"][0]
        .as_array()
        .unwrap()
        .iter()
        .map(|op| {
            (
                op["text"].as_str().unwrap().to_string(),
                op["y"].as_f64().unwrap(),
            )
        })
        .collect()
}

#[test]
fn punctuation_takes_one_em_with_the_space_after_it() {
    let at: Vec<f64> = tops(&[Element::Text("あ、い。」う".into())])
        .iter()
        .map(|(_, y)| *y)
        .collect();
    // 」 comes right after 。, half an em on; い and う an em after what stands before them.
    assert_eq!(at, [0.0, 10.0, 20.0, 30.0, 35.0, 45.0]);
}

#[test]
fn blank_lines_stay_and_the_last_ones_go() {
    let line = |text: &str| Element::Text(text.into());
    let elements = [
        line("一"),
        Element::NewLine,
        Element::NewLine,
        line("二"),
        Element::NewLine,
        line("三"),
        Element::NewLine,
        Element::NewLine,
    ];
    let down = serde_json::to_value(layout_vertical(
        &elements, 10.0, 1.5, 400.0, 400.0, true, false,
    ))
    .unwrap();
    let across =
        serde_json::to_value(layout_horizontal(&elements, 10.0, 1.5, 400.0, true)).unwrap();
    assert_eq!(down["contentWidth"], 60.0);
    assert_eq!(across["contentHeight"], 60.0);
}

#[test]
fn ruby_keeps_the_lines_even_and_its_neighbour_free() {
    let ruby = |base: &str, ruby: &str| Element::Ruby {
        base: base.into(),
        ruby: ruby.into(),
    };
    let elements = [
        ruby("瞼", "まぶた"),
        ruby("慄", "おのの"),
        Element::NewLine,
        Element::Text("字".into()),
    ];
    let down = serde_json::to_value(layout_vertical(
        &elements, 10.0, 1.5, 400.0, 400.0, true, false,
    ))
    .unwrap();
    assert_eq!(down["contentWidth"], 30.0);
    let small: Vec<f64> = down["pages"][0]
        .as_array()
        .unwrap()
        .iter()
        .filter(|op| op["size"] == 5.0)
        .map(|op| op["y"].as_f64().unwrap())
        .collect();
    assert_eq!(small.len(), 6);
    assert!(small.windows(2).all(|w| w[1] - w[0] >= 5.0), "{small:?}");

    // In a row it stands above its base, clear of the line before.
    let across =
        serde_json::to_value(layout_horizontal(&elements, 10.0, 1.5, 400.0, true)).unwrap();
    let ops = across["pages"][0].as_array().unwrap();
    assert_eq!(ops[0]["text"], "瞼");
    assert_eq!(ops[1]["y"].as_f64().unwrap() + 5.0, ops[0]["y"]);
}

#[test]
fn every_page_starts_at_the_same_place() {
    let elements = [Element::Text("字".repeat(41 * 10))];
    let layout = serde_json::to_value(layout_vertical(
        &elements, 10.0, 1.5, 154.0, 100.0, true, true,
    ))
    .unwrap();
    let first: Vec<f64> = layout["pages"]
        .as_array()
        .unwrap()
        .iter()
        .map(|page| page[0]["x"].as_f64().unwrap())
        .collect();
    assert_eq!(first.len(), 5);
    assert!(
        first.iter().all(|x| (x - first[0]).abs() < 0.01),
        "{first:?}"
    );
}
