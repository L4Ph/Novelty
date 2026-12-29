//! Parity tests against the Flutter app's fixtures and tategaki behaviour.

use novelty_works::content::{Element, from_hybrid, to_hybrid};
use novelty_works::sites::bodies::{parse_kakuyomu_content, parse_narou_content};
use novelty_works::sites::pages::{
    kakuyomu_parse_episode, kakuyomu_parse_first_episode, kakuyomu_parse_ranking,
    kakuyomu_parse_search, kakuyomu_parse_toc, kakuyomu_parse_work, narou_parse_api,
    narou_parse_episodes,
};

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

/// Whatever is wrong with the markup of ruby, no character of the text is lost.
#[test]
fn broken_ruby_loses_no_text() {
    for html in [
        "a<ruby><rb>猫</rb><rt>ねこ</rt></ruby>b",
        "a<ruby>猫<rt>ねこ</rt></ruby>b",
        "a<ruby><rb>猫</rb><rt>ねこ</ruby>b",
        "a<ruby><rb>猫</rb></ruby>b",
        "a<ruby><rb>猫</rb><rt></rt></ruby>b",
    ] {
        for read in [parse_narou_content, parse_kakuyomu_content] {
            let text: String = read(&format!("<p>{html}</p>"))
                .into_iter()
                .map(|element| match element {
                    Element::Text(text) | Element::Kenten { base: text, .. } => text,
                    Element::Ruby { base, .. } => base,
                    Element::NewLine => String::new(),
                })
                .collect();
            assert_eq!(text, "a猫b", "{html}");
        }
    }
}

#[test]
fn a_body_of_kakuyomu_in_other_shapes_loses_no_text() {
    let ruby = |base: &str, ruby: &str| Element::Ruby {
        base: base.to_owned(),
        ruby: ruby.to_owned(),
    };
    let text = |text: &str| Element::Text(text.to_owned());
    for (html, expected) in [
        // Without the tag of the base, and with brackets for browsers that know no ruby.
        (
            "<p>一<ruby>漢字<rp>（</rp><rt>かんじ</rt><rp>）</rp></ruby></p>",
            vec![text("一"), ruby("漢字", "かんじ"), Element::NewLine],
        ),
        (
            "<p><ruby><rb></rb>漢<b>字</b><rt>かんじ</rt></ruby></p>",
            vec![ruby("漢字", "かんじ"), Element::NewLine],
        ),
        ("<p>一<br>二</p>", {
            let line = Element::NewLine;
            vec![text("一"), line.clone(), text("二"), line]
        }),
        // A `<` that is no tag, before a letter of more than one byte.
        ("<あ<p>一</p>", vec![text("一"), Element::NewLine]),
        // The body ends where its own tag does, not at the first that is alike.
        (
            r#"<div class="widget-episodeBody js"><div><p>一</p></div><div></div><p>二</p></div><p>外</p>"#,
            vec![text("一"), Element::NewLine, text("二"), Element::NewLine],
        ),
        (
            "<p>一&nbsp;&apos;二</p>",
            vec![text("一 '二"), Element::NewLine],
        ),
    ] {
        assert_eq!(parse_kakuyomu_content(html), expected, "{html}");
    }
}

#[test]
fn the_contents_of_narou_tell_when_an_episode_was_revised() {
    let page = r#"
      <div class="p-eplist__sublist"><a href="/n1/12/" class="p-eplist__subtitle">一&amp;<b>二</b> </a>
        <div class="p-eplist__update">2026/01/01 00:00<span title="2026/02/01 00:00 改稿">（<u>改</u>）</span></div></div>
      <div class="p-eplist__sublist"><a href="https://ncode.syosetu.com/n1/13/" class="p-eplist__subtitle">三</a>
        <div class="p-eplist__update">2026/01/02 00:00</div></div>"#;
    let episodes = narou_parse_episodes(page);
    let seen = |i: usize| {
        let episode = &episodes[i];
        ["index", "subtitle", "url", "update", "revised"].map(|key| episode[key].clone())
    };
    let url = "https://ncode.syosetu.com/n1";
    assert_eq!(
        serde_json::json!([seen(0), seen(1)]),
        serde_json::json!([
            [
                12,
                "一&二",
                format!("{url}/12/"),
                "2026/01/01 00:00",
                "2026/02/01 00:00"
            ],
            [13, "三", format!("{url}/13/"), "2026/01/02 00:00", null],
        ])
    );
    assert_eq!(episodes.as_array().map(Vec::len), Some(2));
}
