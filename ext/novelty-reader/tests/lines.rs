//! How text is broken into columns and rows, and where the characters stand in them.

use novelty_reader::tategaki::layout::Op;
use novelty_reader::tategaki::{Token, layout_horizontal, layout_vertical, parse_text};
use novelty_works::content::Element;

/// What each line of a layout draws, a line being `pitch` along `axis`.
fn lines_of(ops: &[Op], axis: fn(&Op) -> f32, pitch: f32) -> Vec<String> {
    let mut lines: Vec<(f32, String)> = Vec::new();
    for op in ops {
        // A character stands inside its own line, whatever moves it there.
        let line = (axis(op) / pitch).floor();
        let text = op.text.as_str();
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
        let down = layout_vertical(&elements, 10.0, 1.5, 400.0, length, true, false);
        let across = layout_horizontal(&elements, 10.0, 1.5, length, true);
        for (lines, whole) in [
            (lines_of(&down.pages[0], |op| op.x, 15.0), &columns),
            (lines_of(&across.pages[0], |op| op.y, 15.0), &upright),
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

/// Two dots or two dashes are one mark, which may start a line and is not parted; 々 and ゝ stay with
/// what they repeat.
#[test]
fn marks_of_two_are_not_parted_and_nothing_repeats_from_the_line_before() {
    for (text, lines) in [
        ("あいうえお……かき", ["あいうえお", "……かき"]),
        ("あいうえお――かき", ["あいうえお", "――かき"]),
        ("あいうえお──かき", ["あいうえお", "──かき"]),
        ("あいうえお人々は", ["あいうえお", "人々は"]),
        ("あいうえおこゝろ", ["あいうえお", "こゝろ"]),
        ("あいうえ〖かき〗", ["あいうえ", "〖かき〗"]),
    ] {
        let elements = [Element::Text(text.into())];
        let length = if text.contains('〖') { 45.0 } else { 60.0 };
        let across = layout_horizontal(&elements, 10.0, 1.5, length, true);
        assert_eq!(lines_of(&across.pages[0], |op| op.y, 15.0), lines);
        let drawn = lines.map(|line| {
            let tokens = parse_text(line).into_iter();
            tokens
                .map(|token| match token {
                    Token::Char(ch) => ch,
                    token => panic!("{token:?}"),
                })
                .collect::<String>()
        });
        let down = layout_vertical(&elements, 10.0, 1.5, 400.0, length, true, false);
        assert_eq!(lines_of(&down.pages[0], |op| op.x, 15.0), drawn);
    }
}

/// Where each character of `text` starts along a line of the vertical layout.
fn tops(elements: &[Element]) -> Vec<(String, f32)> {
    let layout = layout_vertical(elements, 10.0, 1.5, 400.0, 400.0, true, false);
    let ops = layout.pages[0].iter();
    ops.map(|op| (op.text.clone(), op.y)).collect()
}

#[test]
fn punctuation_takes_one_em_with_the_space_after_it() {
    let at: Vec<f32> = tops(&[Element::Text("あ、い。」う".into())])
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
    let down = layout_vertical(&elements, 10.0, 1.5, 400.0, 400.0, true, false);
    let across = layout_horizontal(&elements, 10.0, 1.5, 400.0, true);
    assert_eq!(down.content_width, 60.0);
    assert_eq!(across.content_height, 60.0);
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
    let down = layout_vertical(&elements, 10.0, 1.5, 400.0, 400.0, true, false);
    assert_eq!(down.content_width, 30.0);
    let small: Vec<f32> = down.pages[0]
        .iter()
        .filter(|op| op.size < 10.0)
        .map(|op| op.y)
        .collect();
    assert_eq!(small.len(), 6);
    assert!(small.windows(2).all(|w| w[1] - w[0] >= 5.0), "{small:?}");

    // In a row it stands above its base, clear of the line before.
    let across = layout_horizontal(&elements, 10.0, 1.5, 400.0, true);
    let ops = &across.pages[0];
    assert_eq!(ops[0].text, "瞼");
    assert_eq!(ops[1].y + 5.0, ops[0].y);
}

#[test]
fn every_page_starts_at_the_same_place() {
    let elements = [Element::Text("字".repeat(41 * 10))];
    let layout = layout_vertical(&elements, 10.0, 1.5, 154.0, 100.0, true, true);
    let first: Vec<f32> = layout.pages.iter().map(|page| page[0].x).collect();
    assert_eq!(first.len(), 5);
    assert!(
        first.iter().all(|x| (x - first[0]).abs() < 0.01),
        "{first:?}"
    );
}

#[test]
fn tategaki_parser_matches_flutter_rules() {
    assert_eq!(
        parse_text("第12話"),
        vec![
            Token::Char('第'),
            Token::Tcy("12".into()),
            Token::Char('話')
        ]
    );
    assert_eq!(
        parse_text("2024年"),
        vec![Token::Rotated("2024".into()), Token::Char('年')]
    );
    assert_eq!(
        parse_text("16,844円"),
        vec![Token::Rotated("16,844".into()), Token::Char('円')]
    );
    assert_eq!(parse_text("Web"), vec![Token::Rotated("Web".into())]);
    assert_eq!(parse_text("I"), vec![Token::Char('I')]);
    assert_eq!(parse_text("%"), vec![Token::Rotated("%".into())]);
    assert_eq!(parse_text("‘"), vec![Token::Char('‘')]);
    assert_eq!(
        parse_text("「」"),
        vec![Token::Char('﹁'), Token::Char('﹂')]
    );
    assert_eq!(
        parse_text("。、"),
        vec![Token::Char('︒'), Token::Char('︑')]
    );
    assert_eq!(
        parse_text("吾輩は｜猫《ねこ》である。"),
        vec![
            Token::Char('吾'),
            Token::Char('輩'),
            Token::Char('は'),
            Token::Ruby {
                base: "猫".chars().collect(),
                ruby: "ねこ".chars().collect()
            },
            Token::Char('で'),
            Token::Char('あ'),
            Token::Char('る'),
            Token::Char('︒'),
        ]
    );
    assert_eq!(
        parse_text("｜《x》")
            .into_iter()
            .filter(|t| matches!(t, Token::Ruby { .. }))
            .count(),
        0
    );
}

#[test]
fn vertical_layout_emits_tcy_rotated_ruby_and_kenten_ops() {
    let elements = vec![
        Element::Text("第12話 2024年 Web ".into()),
        Element::Ruby {
            base: "猫".into(),
            ruby: "ねこ".into(),
        },
        Element::Kenten {
            base: "猫".into(),
            mark: "﹅".into(),
        },
    ];
    let layout = layout_vertical(&elements, 16.0, 1.5, 400.0, 600.0, true, true);
    let ops = &layout.pages[0];
    let texts: Vec<&str> = ops.iter().map(|op| op.text.as_str()).collect();
    assert!(texts.contains(&"12"));
    assert!(texts.contains(&"2024"));
    assert!(texts.contains(&"Web"));
    assert!(texts.contains(&"ね"));
    assert!(texts.contains(&"こ"));
    assert!(texts.contains(&"﹅"));
    assert!(
        ops.iter()
            .any(|op| op.turned.is_some() && op.text == "2024")
    );
    // 2-digit number is tate-chu-yoko: one horizontal run in a single em cell.
    let tcy = ops.iter().find(|op| op.text == "12").unwrap();
    assert!(tcy.turned.is_none());
}

#[test]
fn middle_dots_stay_dots_and_wave_dashes_are_turned() {
    let elements = vec![
        Element::Text("ア・イ〜".into()),
        Element::Ruby {
            base: "猫".into(),
            ruby: "ね～".into(),
        },
        Element::Kenten {
            base: "犬".into(),
            mark: "・".into(),
        },
    ];
    let layout = layout_vertical(&elements, 16.0, 1.5, 400.0, 600.0, true, true);
    let drawn: Vec<(&str, bool)> = layout.pages[0]
        .iter()
        .map(|op| (op.text.as_str(), op.turned.is_some()))
        .collect();
    assert_eq!(
        drawn,
        [
            ("ア", false),
            ("・", false),
            ("イ", false),
            ("〜", true),
            ("猫", false),
            ("ね", false),
            ("～", true),
            ("犬", false),
            ("・", false),
        ]
    );
}

/// `lean/Jlreq/Inline.lean` proves that reading the markup of ruby loses no character.
#[test]
fn ruby_is_read_as_lean_reads_it() {
    let vectors: serde_json::Value =
        serde_json::from_str(include_str!("../../../lean/vectors.json")).unwrap();
    let cases = vectors["inline"].as_array().unwrap();
    assert!(!cases.is_empty());
    for case in cases {
        let ruby = |element: &serde_json::Value| {
            (element["type"] == "ruby")
                .then(|| ["base", "ruby"].map(|part| element[part].as_str().unwrap().to_owned()))
        };
        let expected: Vec<_> = case["elements"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(ruby)
            .collect();
        let input = case["input"].as_str().unwrap();
        let read: Vec<_> = parse_text(input)
            .into_iter()
            .filter_map(|token| match token {
                Token::Ruby { base, ruby } => {
                    Some([base, ruby].map(|part| part.into_iter().collect::<String>()))
                }
                _ => None,
            })
            .collect();
        assert_eq!(read, expected, "{input}");
    }
}
