//! Site page/API parsers (narou API + HTML, kakuyomu Next.js/Apollo HTML).

use serde_json::{Value, json};

pub mod kakuyomu;
pub mod narou;

pub use kakuyomu::{
    kakuyomu_parse_episode, kakuyomu_parse_first_episode, kakuyomu_parse_ranking,
    kakuyomu_parse_search, kakuyomu_parse_toc, kakuyomu_parse_work,
};
pub use narou::{narou_parse_api, narou_parse_episode, narou_parse_episodes};

fn find_between<'a>(hay: &'a str, start: &str, end: &str) -> Option<&'a str> {
    let s = hay.find(start)? + start.len();
    let e = hay[s..].find(end)? + s;
    Some(&hay[s..e])
}

pub(crate) fn attr_value(tag: &str, attr: &str) -> Option<String> {
    let pat = format!("{attr}=");
    let idx = tag.find(&pat)? + pat.len();
    let rest = &tag[idx..];
    let quote = rest.chars().next()?;
    if quote == '"' || quote == '\'' {
        let inner = &rest[1..];
        let end = inner.find(quote)?;
        Some(inner[..end].to_owned())
    } else {
        let end = rest
            .find(|c: char| c.is_whitespace() || c == '>')
            .unwrap_or(rest.len());
        Some(rest[..end].to_owned())
    }
}

pub(crate) fn episode_json(
    index: i64,
    subtitle: Option<String>,
    url: Option<String>,
    update: Option<String>,
    revised: Option<String>,
) -> Value {
    json!({
        "index": index,
        "subtitle": subtitle,
        "url": url,
        "update": update,
        "revised": revised,
    })
}
