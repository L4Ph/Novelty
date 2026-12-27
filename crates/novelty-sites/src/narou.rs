//! Narou API and HTML parsing.

use serde_json::{Value, json};

use crate::{attr_value, episode_json, find_between};
use novelty_content::{decode_entities, strip_tags};

/// Parses a narou table-of-contents page into episodes JSON.
#[must_use]
pub fn narou_parse_episodes(html: &str) -> Value {
    let mut episodes = Vec::new();
    let mut pos = 0;
    while let Some(rel) = html[pos..].find("p-eplist__sublist") {
        let idx = pos + rel;
        let after = idx + "p-eplist__sublist".len();
        let next = html[after..]
            .find("p-eplist__sublist")
            .map_or(html.len(), |n| after + n);
        let chunk = &html[idx..next];
        let subtitle_info = chunk.find("p-eplist__subtitle").and_then(|i| {
            let tag_start = chunk[..i].rfind('<').unwrap_or(i);
            let tag_end = chunk[i..].find('>').map(|g| i + g + 1)?;
            let tag = &chunk[tag_start..tag_end];
            let close = chunk[tag_end..].find("</a>").map(|c| tag_end + c)?;
            Some((tag.to_owned(), chunk[tag_end..close].to_owned()))
        });
        let (subtitle, href) = match subtitle_info {
            Some((tag, text)) => (
                Some(decode_entities(&strip_tags(&text)).trim().to_owned()),
                attr_value(&tag, "href"),
            ),
            None => (None, None),
        };
        let url = href.map(|h| {
            if h.starts_with("http") {
                h
            } else {
                format!("https://ncode.syosetu.com{h}")
            }
        });
        let index = url
            .as_deref()
            .and_then(|u| {
                let parts: Vec<&str> = u.split('/').filter(|s| !s.is_empty()).collect();
                parts.iter().rev().find_map(|p| p.parse::<i64>().ok())
            })
            .unwrap_or(0);
        let (update, revised) = chunk.find("p-eplist__update").map_or((None, None), |i| {
            let tag_end = chunk[i..].find('>').map_or(chunk.len(), |g| i + g + 1);
            let end = chunk[tag_end..]
                .find("</div>")
                .map_or(chunk.len(), |c| tag_end + c);
            let raw = strip_tags(&chunk[tag_end..end]);
            let update_text = {
                let mut out = String::new();
                let mut depth = 0;
                for ch in raw.chars() {
                    match ch {
                        '（' | '(' => depth += 1,
                        '）' | ')' => depth = (depth - 1).max(0),
                        _ if depth == 0 => out.push(ch),
                        _ => {}
                    }
                }
                out.trim().to_owned()
            };
            let revised_attr = chunk[i..end]
                .find("<span")
                .and_then(|s| {
                    let tag_end = chunk[i + s..].find('>').map(|g| i + s + g + 1)?;
                    attr_value(&chunk[i + s..tag_end], "title")
                })
                .map(|t| t.replace(" 改稿", "").trim().to_owned());
            (
                if update_text.is_empty() {
                    None
                } else {
                    Some(update_text)
                },
                revised_attr.filter(|r| !r.is_empty()),
            )
        });
        episodes.push(episode_json(
            index,
            subtitle.as_deref(),
            url.as_deref(),
            update.as_deref(),
            revised.as_deref(),
        ));
        pos = next.max(after);
    }
    Value::Array(episodes)
}

/// Parses a narou episode page into `{ title, index, bodyHtml }`.
#[must_use]
pub fn narou_parse_episode(html: &str, is_short: bool) -> Value {
    let title = if is_short {
        find_between(html, "p-novel__title\">", "</h1>")
    } else {
        find_between(html, "p-novel__title--rensai\">", "</h1>")
            .or_else(|| find_between(html, "p-novel__title\">", "</h1>"))
    }
    .map(|t| decode_entities(&strip_tags(t)).trim().to_owned());
    let index = find_between(html, "p-novel__number\">", "</div>")
        .and_then(|t| t.split('/').next())
        .and_then(|n| n.trim().parse::<i64>().ok())
        .or(Some(1));
    let mut body = String::new();
    let mut pos = 0;
    while let Some(rel) = html[pos..].find("p-novel__text") {
        let idx = pos + rel;
        let tag_start = html[..idx].rfind('<').unwrap_or(idx);
        let tag_end = html[idx..].find('>').map_or(html.len(), |g| idx + g + 1);
        let tag = &html[tag_start..tag_end];
        let class = attr_value(tag, "class").unwrap_or_default();
        if class.contains("--preface") || class.contains("--afterword") {
            pos = tag_end;
            continue;
        }
        let close = html[tag_end..]
            .find("</div>")
            .map_or(html.len(), |c| tag_end + c);
        body.push_str(&html[tag_end..close]);
        pos = close + 6;
        if pos >= html.len() {
            break;
        }
    }
    json!({"title": title, "index": index, "bodyHtml": body})
}

fn novel_from_narou(item: &Value) -> Value {
    let get_str = |k: &str| item.get(k).and_then(Value::as_str).map(decode_entities);
    let get_i64 = |k: &str| {
        item.get(k).and_then(|v| {
            v.as_i64()
                .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
        })
    };
    let ncode = get_str("ncode").unwrap_or_default().to_ascii_lowercase();
    let general_all_no = get_i64("general_all_no");
    let novel_type = get_i64("noveltype")
        .or_else(|| get_i64("novel_type"))
        .or_else(|| {
            Some(if general_all_no.unwrap_or(2) <= 1 {
                2
            } else {
                1
            })
        });
    let genre = item.get("genre").map(|v| match v {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => String::new(),
    });
    json!({
        "source": "narou",
        "workId": ncode,
        "title": get_str("title"),
        "writer": get_str("writer"),
        "userId": get_i64("userid"),
        "story": get_str("story"),
        "novelType": novel_type,
        "end": get_i64("end"),
        "genreId": genre,
        "isr15": get_i64("isr15"),
        "isbl": get_i64("isbl"),
        "isgl": get_i64("isgl"),
        "iszankoku": get_i64("iszankoku"),
        "istensei": get_i64("istensei"),
        "istenni": get_i64("istenni"),
        "keyword": get_str("keyword"),
        "globalPoint": get_i64("global_point"),
        "fav": get_i64("fav_novel_cnt"),
        "reviewCount": get_i64("review_cnt"),
        "rateCount": get_i64("all_hyoka_cnt"),
        "allPoint": get_i64("all_point").or_else(|| get_i64("global_point")),
        "pointCount": get_i64("all_hyoka_cnt"),
        "dailyPoint": get_i64("daily_point"),
        "weeklyPoint": get_i64("weekly_point"),
        "monthlyPoint": get_i64("monthly_point"),
        "quarterPoint": get_i64("quarter_point"),
        "yearlyPoint": get_i64("yearly_point"),
        "generalAllNo": general_all_no,
        "novelUpdatedAt": get_str("novelupdated_at").or_else(|| get_str("novel_updated_at")),
        "cachedAt": null,
        "isPrivate": false,
    })
}

/// Parses a narou API JSON response into `{ allCount, novels }`.
/// # Errors
/// Returns an error message when the operation fails.
pub fn narou_parse_api(text: &str) -> Result<Value, String> {
    let value: Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
    let items = match value {
        Value::Array(items) => items,
        other => vec![other],
    };
    let all_count = items
        .first()
        .and_then(|m| m.get("allcount"))
        .and_then(|v| {
            v.as_i64()
                .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
        })
        .unwrap_or(0);
    let novels: Vec<Value> = items.iter().skip(1).map(novel_from_narou).collect();
    Ok(json!({"allCount": all_count, "novels": novels}))
}
