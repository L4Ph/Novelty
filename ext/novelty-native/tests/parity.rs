//! Parity tests against the Flutter app's fixtures and tategaki behaviour.

use novelty_content::{Element, from_hybrid, to_hybrid};
use novelty_parsers::{parse_kakuyomu_content, parse_narou_content};
use novelty_sites::{
    kakuyomu_parse_episode, kakuyomu_parse_first_episode, kakuyomu_parse_ranking,
    kakuyomu_parse_search, kakuyomu_parse_toc, kakuyomu_parse_work, narou_parse_api,
    narou_parse_episodes,
};
use novelty_tategaki::{Token, layout_vertical, parse_text};

const NAROU_NOVEL: &str = include_str!("fixtures/narou/novel.json");
const NAROU_SHORT: &str = include_str!("fixtures/narou/short.json");
const NAROU_SEARCH: &str = include_str!("fixtures/narou/search.json");
const NAROU_RANKING: &str = include_str!("fixtures/narou/ranking.json");
const NAROU_NOT_FOUND: &str = include_str!("fixtures/narou/not_found.json");

const KAKU_WORK: &str = include_str!("fixtures/kakuyomu/work_page.html");
const KAKU_TOC: &str = include_str!("fixtures/kakuyomu/toc.html");
const KAKU_EPISODE: &str = include_str!("fixtures/kakuyomu/episode_page.html");
const KAKU_SEARCH: &str = include_str!("fixtures/kakuyomu/search_page.html");
const KAKU_RANKING: &str = include_str!("fixtures/kakuyomu/ranking_page.html");

#[test]
fn narou_api_contract_fixtures() {
    let novel = narou_parse_api(NAROU_NOVEL).unwrap();
    let n = &novel["novels"][0];
    assert_eq!(n["workId"], "n9669bn");
    assert_eq!(n["title"], "桜一分咲き");
    assert_eq!(n["userId"], 73722);
    assert_eq!(n["novelType"], 2);
    assert_eq!(n["generalAllNo"], 1);
    assert_eq!(n["genreId"], "102");
    assert!(n["globalPoint"].is_i64());
    assert!(n["allPoint"].is_i64());
    assert!(n["keyword"].is_string());
    let updated = n["novelUpdatedAt"].as_str().unwrap();
    assert_eq!(updated.len(), 19);
    assert!(updated.as_bytes()[4] == b'-' && updated.as_bytes()[10] == b' ');

    let short = narou_parse_api(NAROU_SHORT).unwrap();
    assert_eq!(short["novels"][0]["novelType"], 2);
    assert_eq!(short["novels"][0]["generalAllNo"], 1);

    let search = narou_parse_api(NAROU_SEARCH).unwrap();
    assert_eq!(search["allCount"], 56455);
    assert_eq!(search["novels"].as_array().unwrap().len(), 1);
    assert_eq!(search["novels"][0]["workId"], "n5680mx");
    assert_eq!(search["novels"][0]["novelType"], 1);

    let ranking = narou_parse_api(NAROU_RANKING).unwrap();
    assert_eq!(ranking["allCount"], 1_273_206);
    assert_eq!(ranking["novels"][0]["workId"], "n2710db");
    assert_eq!(ranking["novels"][0]["generalAllNo"], 662);

    let not_found = narou_parse_api(NAROU_NOT_FOUND).unwrap();
    assert_eq!(not_found["allCount"], 0);
    assert!(not_found["novels"].as_array().unwrap().is_empty());
}

#[test]
fn kakuyomu_work_toc_episode_fixtures() {
    let work_id = "16818023211929539879";
    let work = kakuyomu_parse_work(KAKU_WORK, work_id).unwrap();
    assert_eq!(work["source"], "kakuyomu");
    assert_eq!(work["workId"], work_id);
    assert_eq!(
        work["title"],
        "【書籍化】魔術帝の参謀は二度目の破滅を打ち砕く"
    );
    assert_eq!(work["writer"], "Sty");
    assert!(
        work["story"]
            .as_str()
            .unwrap()
            .starts_with("突出した才を持った六人の帝王")
    );
    assert_eq!(work["genreId"], "FANTASY");
    assert_eq!(work["end"], 1);
    assert_eq!(work["novelType"], 1);
    assert_eq!(work["generalAllNo"], 123);
    assert!(work["keyword"].as_str().unwrap().contains("剣と魔法"));

    let first = kakuyomu_parse_first_episode(KAKU_WORK, work_id).unwrap();
    assert_eq!(first, "16818023211929635009");

    let toc = kakuyomu_parse_toc(KAKU_TOC);
    let episodes = toc.as_array().unwrap();
    assert_eq!(episodes.len(), 123);
    assert_eq!(episodes[0]["index"], 1);
    assert_eq!(episodes[122]["index"], 123);
    assert_eq!(episodes[0]["subtitle"], "破滅と回帰");
    assert_eq!(
        episodes[0]["url"],
        format!("https://kakuyomu.jp/works/{work_id}/episodes/16818023211929635009")
    );
    assert_eq!(episodes[0]["update"], "2024年1月15日");

    let episode = kakuyomu_parse_episode(KAKU_EPISODE);
    assert_eq!(episode["title"], "破滅と回帰");
    assert!(
        episode["bodyHtml"]
            .as_str()
            .unwrap()
            .contains("<p id=\"p1\">")
    );
}

#[test]
fn kakuyomu_search_and_ranking_fixtures() {
    let search = kakuyomu_parse_search(KAKU_SEARCH).unwrap();
    assert_eq!(search["allCount"], 83);
    assert_eq!(search["novels"].as_array().unwrap().len(), 5);
    assert!(
        search["novels"][0]["title"]
            .as_str()
            .is_some_and(|s| !s.is_empty())
    );

    let ranking = kakuyomu_parse_ranking(KAKU_RANKING).unwrap();
    assert_eq!(ranking["hasNextPage"], true);
    let novels = ranking["novels"].as_array().unwrap();
    assert_eq!(novels.len(), 2);
    assert_eq!(novels[0]["workId"], "2912051603474311296");
    assert_eq!(novels[0]["title"], "宮廷魔導師選抜試験を記念受験した田舎者");
    assert_eq!(novels[0]["writer"], "古野ジョン");
    assert_eq!(novels[0]["genreId"], "FANTASY");
    assert_eq!(novels[0]["generalAllNo"], 27);
    assert_eq!(novels[0]["end"], 1);
    assert_eq!(novels[0]["allPoint"], 13730);
}

#[test]
fn kakuyomu_episode_body_parses_ruby_and_paragraphs() {
    let episode = kakuyomu_parse_episode(KAKU_EPISODE);
    let body_html = episode["bodyHtml"].as_str().unwrap();
    let elements = parse_kakuyomu_content(body_html);
    assert!(elements.contains(&Element::Ruby {
        base: "熾天使".into(),
        ruby: "セラフ".into()
    }));
    assert!(
        elements
            .iter()
            .any(|e| matches!(e, Element::Text(t) if t.contains("炎の海")))
    );
    assert!(elements.contains(&Element::NewLine));
}

#[test]
fn narou_episode_body_and_toc_parsing() {
    let html = "<p>これはテストです。<ruby><rb>山田</rb><rt>やまだ</rt></ruby>太郎。<br>改行も入ります。</p>";
    let elements = parse_narou_content(html);
    assert_eq!(
        elements,
        vec![
            Element::Text("これはテストです。".into()),
            Element::Ruby {
                base: "山田".into(),
                ruby: "やまだ".into()
            },
            Element::Text("太郎。".into()),
            Element::NewLine,
            Element::Text("改行も入ります。".into()),
            Element::NewLine,
        ]
    );
    let toc = narou_parse_episodes(
        r#"<div class="p-eplist__sublist"><a href="/n1234ab/1/" class="p-eplist__subtitle">第一話</a><div class="p-eplist__update">2024/01/01 00:00 <span title="2024/01/02 00:00 改稿">（改稿）</span></div></div>"#,
    );
    let eps = toc.as_array().unwrap();
    assert_eq!(eps.len(), 1);
    assert_eq!(eps[0]["index"], 1);
    assert_eq!(eps[0]["subtitle"], "第一話");
    assert_eq!(eps[0]["url"], "https://ncode.syosetu.com/n1234ab/1/");
    assert_eq!(eps[0]["revised"], "2024/01/02 00:00");
}

#[test]
fn hybrid_json_roundtrip_and_markup() {
    let elements = vec![
        Element::Text("吾輩は".into()),
        Element::Ruby {
            base: "猫".into(),
            ruby: "ねこ".into(),
        },
        Element::Text("である。".into()),
        Element::NewLine,
        Element::Kenten {
            base: "猫".into(),
            mark: "﹅".into(),
        },
    ];
    let hybrid = to_hybrid(&elements);
    assert!(hybrid.contains("\"off\":3"));
    assert_eq!(from_hybrid(&hybrid).unwrap(), elements);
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
    let pages = layout["pages"].as_array().unwrap();
    assert!(!pages.is_empty());
    let ops = pages[0].as_array().unwrap();
    let texts: Vec<&str> = ops.iter().filter_map(|op| op["text"].as_str()).collect();
    assert!(texts.contains(&"12"));
    assert!(texts.contains(&"2024"));
    assert!(texts.contains(&"Web"));
    assert!(texts.contains(&"ね"));
    assert!(texts.contains(&"こ"));
    assert!(texts.contains(&"﹅"));
    assert!(
        ops.iter()
            .any(|op| op["rotate"] == true && op["text"] == "2024")
    );
    // 2-digit number is tate-chu-yoko: one horizontal run in a single em cell.
    let tcy = ops.iter().find(|op| op["text"] == "12").unwrap();
    assert!(tcy["rotate"].is_null());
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
    let ops = layout["pages"][0].as_array().unwrap();
    let drawn: Vec<(&str, bool)> = ops
        .iter()
        .map(|op| (op["text"].as_str().unwrap(), op["rotate"] == true))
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

/// Whatever the height, no character is lost, and no column starts with 。 or ends with 「.
#[test]
fn columns_break_where_they_may_and_keep_every_character() {
    let text = "婚約破棄された悪役令嬢ですが、そういう女、前のグループにもいました。\n\
                「えっ！？」と言った。「うそ、でしょう？」\nうわぁぁぁぁぁぁぁぁぁぁぁぁぁぁ。";
    for height in 3_u8..40 {
        let layout = layout_vertical(
            &[Element::Text(text.into())],
            10.0,
            1.5,
            400.0,
            f32::from(height).mul_add(10.0, 5.0),
            true,
            false,
        );
        let mut columns: Vec<(String, String)> = Vec::new();
        for op in layout["pages"][0].as_array().unwrap() {
            // Columns are 15 wide; a character stands inside its own.
            let column = format!("{:.0}", (op["x"].as_f64().unwrap() / 15.0).floor());
            let ch = op["text"].as_str().unwrap();
            match columns.last_mut() {
                Some((at, run)) if *at == column => run.push_str(ch),
                _ => columns.push((column, ch.to_string())),
            }
        }
        let drawn: String = columns.iter().map(|(_, run)| run.as_str()).collect();
        let whole: String = parse_text(text)
            .iter()
            .filter_map(|t| match t {
                Token::Char(ch) => Some(*ch),
                _ => None,
            })
            .collect();
        assert_eq!(drawn, whole, "height {height}");
        for (_, run) in columns.iter().filter(|_| height > 3) {
            assert!(
                !run.starts_with(['︒', '︑', '﹂', '︕', '︖']),
                "height {height}: {run}"
            );
            assert!(!run.ends_with('﹁'), "height {height}: {run}");
        }
    }
}
