//! Where the sites have what, and what their pages say.

use serde_json::Value;

use crate::types::{RankingInput, SearchInput, Source};

/// The fields asked of Narou's API: every one the parser reads.
pub const NAROU_OF: &str = "t-n-u-w-s-bg-g-k-gf-gl-nt-e-ga-l-ti-i-ir-ibl-igl-izk-its-iti-gp-dp-wp-mp-qp-yp-f-imp-r-a-ah-sa-ka-nu-ua";

const NAROU_API: &str = "https://api.syosetu.com/novelapi/api/";
/// Works on one page of a list.
pub const PAGE: i32 = 20;
/// Narou's API starts no list past its 2000th work.
const NAROU_LAST_START: i32 = 2000;
/// Episodes on one page of Narou's table of contents.
const NAROU_PART: i32 = 100;

/// The part of a table of contents an episode is in; Kakuyomu gives all of it at once.
#[must_use]
pub const fn part_of(source: Source, episode: i32) -> i32 {
    match source {
        Source::Narou => (episode + NAROU_PART - 1) / NAROU_PART,
        Source::Kakuyomu => 1,
    }
}

fn encoded(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for byte in text.bytes() {
        match byte {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'*' | b'-' | b'.' | b'_' => {
                out.push(char::from(byte));
            }
            b' ' => out.push('+'),
            _ => {
                const HEX: &[u8; 16] = b"0123456789ABCDEF";
                out.push('%');
                out.push(char::from(HEX[usize::from(byte >> 4)]));
                out.push(char::from(HEX[usize::from(byte & 15)]));
            }
        }
    }
    out
}

fn address(base: &str, params: &[(&str, Option<String>)]) -> String {
    let query: Vec<String> = params
        .iter()
        .filter_map(|(name, value)| {
            let value = value.as_ref().filter(|value| !value.is_empty())?;
            Some(format!("{name}={}", encoded(value)))
        })
        .collect();
    format!("{base}?{}", query.join("&"))
}

fn on(yes: bool) -> Option<String> {
    yes.then(|| "1".to_owned())
}

fn narou_page(page: i32) -> [(&'static str, Option<String>); 4] {
    [
        ("out", Some("json".to_owned())),
        ("of", Some(NAROU_OF.to_owned())),
        ("lim", Some(PAGE.to_string())),
        ("st", Some(((page - 1) * PAGE + 1).to_string())),
    ]
}

fn from_second(page: i32) -> Option<String> {
    (page > 1).then(|| page.to_string())
}

#[must_use]
pub fn work(source: Source, work_id: &str) -> String {
    match source {
        Source::Narou => address(
            NAROU_API,
            &[
                ("ncode", Some(work_id.to_lowercase())),
                ("out", Some("json".to_owned())),
                ("of", Some(NAROU_OF.to_owned())),
            ],
        ),
        Source::Kakuyomu => format!("https://kakuyomu.jp/works/{work_id}"),
    }
}

#[must_use]
pub fn narou_part(work_id: &str, part: i32) -> String {
    let start = format!("https://ncode.syosetu.com/{}/", work_id.to_lowercase());
    if part <= 1 {
        start
    } else {
        format!("{start}?p={part}")
    }
}

#[must_use]
pub fn narou_episode(work_id: &str, episode: i32, short: bool) -> String {
    let start = narou_part(work_id, 1);
    if short {
        start
    } else {
        format!("{start}{episode}/")
    }
}

#[must_use]
pub fn author(user_id: i64) -> String {
    address(
        NAROU_API,
        &[
            ("userid", Some(user_id.to_string())),
            ("out", Some("json".to_owned())),
            ("of", Some(NAROU_OF.to_owned())),
            ("lim", Some("500".to_owned())), // The most the API gives.
        ],
    )
}

#[must_use]
pub fn search(query: &SearchInput, page: i32) -> String {
    let lower = |text: &Option<String>| text.as_ref().map(|text| text.to_lowercase());
    match query.source {
        Source::Narou => {
            let mut params = vec![
                ("word", query.word.clone()),
                ("notword", query.notword.clone()),
                ("title", on(query.title)),
                ("ex", on(query.ex)),
                ("keyword", on(query.keyword)),
                ("wname", on(query.wname)),
                ("genre", query.genre_id.clone()),
                ("type", query.kind.clone()),
                ("order", query.order.clone()),
            ];
            params.extend(narou_page(page));
            address(NAROU_API, &params)
        }
        Source::Kakuyomu => address(
            "https://kakuyomu.jp/search",
            &[
                ("q", query.word.clone()),
                ("genre_name", lower(&query.genre_id)),
                ("serial_status", query.serial_status.clone()),
                (
                    "total_character_count_range",
                    query.total_character_count_range.clone(),
                ),
                ("page", from_second(page)),
            ],
        ),
    }
}

#[must_use]
pub fn ranking(query: &RankingInput, page: i32) -> String {
    match query.source {
        Source::Narou => {
            let mut params = vec![("order", Some(query.path.clone()))];
            params.extend(narou_page(page));
            params.push(("type", query.only_ongoing.then(|| "r".to_owned())));
            params.push(("genre", query.genre_id.clone()));
            address(NAROU_API, &params)
        }
        Source::Kakuyomu => {
            let genre = query
                .genre_id
                .as_ref()
                .map_or_else(|| "all".to_owned(), |genre| genre.to_lowercase());
            address(
                &format!("https://kakuyomu.jp/rankings/{genre}/{}", query.path),
                &[
                    ("work_variation", Some("long".to_owned())),
                    ("page", from_second(page)),
                ],
            )
        }
    }
}

/// Whether a ranking of Narou's goes on after a page with so many works.
#[must_use]
pub const fn narou_goes_on(works: usize, page: i32) -> bool {
    works >= PAGE as usize && page * PAGE < NAROU_LAST_START
}

/// The works of a list, as the database takes them, and what else the site says of it.
#[derive(Debug, Default)]
pub struct Listed {
    pub novels: Vec<Value>,
    pub all_count: i32,
    pub has_more: bool,
}

fn listed(mut parsed: Value) -> Listed {
    let novels = match parsed.get_mut("novels").map(Value::take) {
        Some(Value::Array(novels)) => novels,
        _ => Vec::new(),
    };
    Listed {
        novels,
        all_count: parsed["allCount"]
            .as_i64()
            .and_then(|n| i32::try_from(n).ok())
            .unwrap_or(0),
        has_more: parsed["hasNextPage"].as_bool().unwrap_or(false),
    }
}

/// # Errors
/// When the page is not what it was.
pub fn read_narou_list(text: &str) -> Result<Listed, String> {
    novelty_sites::narou_parse_api(text).map(listed)
}

/// # Errors
/// When the page is not what it was.
pub fn read_search(source: Source, text: &str) -> Result<Listed, String> {
    match source {
        Source::Narou => read_narou_list(text),
        Source::Kakuyomu => novelty_sites::kakuyomu_parse_search(text).map(listed),
    }
}

/// # Errors
/// When the page is not what it was.
pub fn read_ranking(query: &RankingInput, page: i32, text: &str) -> Result<Listed, String> {
    match query.source {
        Source::Narou => read_narou_list(text).map(|mut found| {
            found.has_more = narou_goes_on(found.novels.len(), page);
            found
        }),
        Source::Kakuyomu => {
            novelty_sites::kakuyomu_parse_ranking(text)
                .map(listed)
                .map(|mut found| {
                    // Kakuyomu's rankings know no "still running".
                    found
                        .novels
                        .retain(|novel| !query.only_ongoing || novel["end"] == 1);
                    found
                })
        }
    }
}

/// The body of an episode's page: its text, and the title it has there.
#[must_use]
pub fn read_episode(source: Source, short: bool, html: &str) -> (String, Option<String>) {
    let (page, elements) = match source {
        Source::Narou => {
            let page = novelty_sites::narou_parse_episode(html, short);
            let body = page["bodyHtml"].as_str().unwrap_or_default();
            let elements = novelty_parsers::parse_narou_content(body);
            (page, elements)
        }
        Source::Kakuyomu => {
            let page = novelty_sites::kakuyomu_parse_episode(html);
            let body = page["bodyHtml"].as_str().unwrap_or_default();
            let elements = novelty_parsers::parse_kakuyomu_content(body);
            (page, elements)
        }
    };
    let title = page["title"].as_str().map(str::to_owned);
    (novelty_content::to_hybrid(&elements), title)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_site_is_asked_for_its_filters() {
        let narou = RankingInput {
            path: "dailypoint".to_owned(),
            only_ongoing: true,
            genre_id: Some("201".to_owned()),
            ..RankingInput::default()
        };
        let asked = ranking(&narou, 2);
        for part in ["order=dailypoint", "type=r", "genre=201", "st=21", "-k-"] {
            assert!(asked.contains(part), "{part} in {asked}");
        }
        let kakuyomu = RankingInput {
            source: Source::Kakuyomu,
            path: "weekly".to_owned(),
            genre_id: Some("LOVE_STORY".to_owned()),
            ..RankingInput::default()
        };
        assert_eq!(
            ranking(&kakuyomu, 1),
            "https://kakuyomu.jp/rankings/love_story/weekly?work_variation=long"
        );
        let words = SearchInput {
            word: Some("異世界 転生".to_owned()),
            ..SearchInput::default()
        };
        assert!(
            search(&words, 1).contains("word=%E7%95%B0%E4%B8%96%E7%95%8C+%E8%BB%A2%E7%94%9F&out")
        );
    }

    #[test]
    fn a_part_of_the_contents_is_a_hundred_episodes_of_narou() {
        assert_eq!(
            [1, 100, 101].map(|episode| part_of(Source::Narou, episode)),
            [1, 1, 2]
        );
        assert_eq!(part_of(Source::Kakuyomu, 500), 1);
        assert_eq!(narou_part("N1AB", 1), "https://ncode.syosetu.com/n1ab/");
        assert_eq!(narou_part("n1ab", 3), "https://ncode.syosetu.com/n1ab/?p=3");
        assert_eq!(
            narou_episode("n1ab", 7, true),
            "https://ncode.syosetu.com/n1ab/"
        );
        assert!(narou_goes_on(20, 99) && !narou_goes_on(20, 100) && !narou_goes_on(19, 1));
    }
}
