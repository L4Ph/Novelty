//! Site page/API parsers (narou API + HTML, kakuyomu Next.js/Apollo HTML).

use serde_json::{Value, json};

use crate::content::{decode_entities, strip_tags};

fn find_between<'a>(hay: &'a str, start: &str, end: &str) -> Option<&'a str> {
    let s = hay.find(start)? + start.len();
    let e = hay[s..].find(end)? + s;
    Some(&hay[s..e])
}

fn attr_value(tag: &str, attr: &str) -> Option<String> {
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

fn episode_json(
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

/// Parses a narou table-of-contents page into episodes JSON.
pub fn narou_parse_episodes(html: &str) -> Value {
    let mut episodes = Vec::new();
    let mut pos = 0;
    while let Some(rel) = html[pos..].find("p-eplist__sublist") {
        let idx = pos + rel;
        let chunk_end = html[idx..]
            .find("p-eplist__sublist")
            .map_or(html.len(), |next| idx + next.max(1));
        let chunk = &html[idx..chunk_end.max(idx + 1)];
        let subtitle_tag = find_between(chunk, "p-eplist__subtitle", ">")
            .and_then(|_| chunk.find("p-eplist__subtitle"))
            .and_then(|i| {
                let tag_end = chunk[i..].find('>').map(|g| i + g + 1)?;
                let tag = &chunk[i..tag_end];
                let close = chunk[tag_end..].find("</a>").map(|c| tag_end + c)?;
                Some((tag.to_owned(), chunk[tag_end..close].to_owned()))
            });
        let (subtitle, href) = match subtitle_tag {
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
        let (update, revised) = match chunk.find("p-eplist__update") {
            Some(i) => {
                let tag_end = chunk[i..].find('>').map_or(chunk.len(), |g| i + g + 1);
                let end = chunk[tag_end..]
                    .find("</div>")
                    .map_or(chunk.len(), |c| tag_end + c);
                let raw = strip_tags(&chunk[tag_end..end]);
                let cleaned: String = raw.chars().collect();
                let update_text = {
                    let mut out = String::new();
                    let mut depth = 0;
                    for ch in cleaned.chars() {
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
            }
            None => (None, None),
        };
        episodes.push(episode_json(index, subtitle, url, update, revised));
        pos = chunk_end.max(idx + 1);
    }
    Value::Array(episodes)
}

/// Parses a narou episode page into `{ title, index, bodyHtml }`.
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

fn parse_apollo_state(html: &str) -> Result<Value, String> {
    let script = html
        .find("id=\"__NEXT_DATA__\"")
        .and_then(|i| html[i..].find('>').map(|g| i + g + 1))
        .ok_or_else(|| "__NEXT_DATA__ not found".to_owned())?;
    let end = html[script..]
        .find("</script>")
        .ok_or_else(|| "__NEXT_DATA__ end not found".to_owned())?
        + script;
    let data: Value = serde_json::from_str(&html[script..end]).map_err(|e| e.to_string())?;
    data.pointer("/props/pageProps/__APOLLO_STATE__")
        .cloned()
        .ok_or_else(|| "__APOLLO_STATE__ not found".to_owned())
}

fn work_to_novel(work: &Value, apollo: &Value) -> Value {
    let author_ref = work.pointer("/author/__ref").and_then(Value::as_str);
    let author = author_ref.and_then(|r| apollo.get(r));
    let writer = author.and_then(|a| {
        a.get("activityName")
            .and_then(Value::as_str)
            .or_else(|| a.get("name").and_then(Value::as_str))
    });
    let episode_count = work.get("publicEpisodeCount").and_then(Value::as_i64);
    let end = match work.get("serialStatus").and_then(Value::as_str) {
        Some("RUNNING") => Some(1),
        Some("COMPLETED") => Some(0),
        _ => None,
    };
    let novel_type = episode_count.map(|n| if n == 1 { 2 } else { 1 });
    let keyword = work
        .get("tagLabels")
        .and_then(Value::as_array)
        .map(|tags| {
            tags.iter()
                .filter_map(Value::as_str)
                .collect::<Vec<_>>()
                .join(" ")
        })
        .map(|s| decode_entities(&s));
    json!({
        "source": "kakuyomu",
        "workId": work.get("id").and_then(Value::as_str),
        "title": work.get("title").and_then(Value::as_str).map(decode_entities),
        "writer": writer.map(decode_entities),
        "userId": null,
        "story": work.get("introduction").and_then(Value::as_str).map(decode_entities),
        "novelType": novel_type,
        "end": end,
        "genreId": work.get("genre").and_then(Value::as_str),
        "isr15": null,
        "isbl": null,
        "isgl": null,
        "iszankoku": null,
        "istensei": null,
        "istenni": null,
        "keyword": keyword,
        "globalPoint": null,
        "fav": null,
        "reviewCount": null,
        "rateCount": null,
        "allPoint": work.get("totalReviewPoint").and_then(Value::as_i64),
        "pointCount": null,
        "dailyPoint": null,
        "weeklyPoint": null,
        "monthlyPoint": null,
        "quarterPoint": null,
        "yearlyPoint": null,
        "generalAllNo": episode_count,
        "novelUpdatedAt": work.get("lastEpisodePublishedAt").and_then(Value::as_str),
        "cachedAt": null,
        "isPrivate": false,
    })
}

/// Parses a kakuyomu work page into a novel JSON.
pub fn kakuyomu_parse_work(html: &str, work_id: &str) -> Result<Value, String> {
    let apollo = parse_apollo_state(html)?;
    let key = format!("Work:{work_id}");
    let work = apollo
        .get(&key)
        .ok_or_else(|| "Work data not found".to_owned())?;
    Ok(work_to_novel(work, &apollo))
}

fn kakuyomu_first_episode_id(html: &str, work_id: &str) -> Result<String, String> {
    let apollo = parse_apollo_state(html)?;
    let key = format!("Work:{work_id}");
    let ref_str = apollo
        .get(&key)
        .and_then(|w| w.pointer("/firstPublicEpisodeUnion/__ref"))
        .and_then(Value::as_str)
        .ok_or_else(|| "first episode not found".to_owned())?;
    ref_str
        .strip_prefix("Episode:")
        .map(str::to_owned)
        .ok_or_else(|| "first episode is not an Episode ref".to_owned())
}

/// Parses a kakuyomu work page to find the first episode id (needed for the TOC URL).
pub fn kakuyomu_parse_first_episode(html: &str, work_id: &str) -> Result<String, String> {
    kakuyomu_first_episode_id(html, work_id)
}

/// Parses a kakuyomu episode sidebar HTML into episodes JSON.
pub fn kakuyomu_parse_toc(html: &str) -> Value {
    let mut episodes = Vec::new();
    let mut pos = 0;
    let mut index = 1_i64;
    while let Some(rel) = html[pos..].find("widget-toc-episode") {
        let idx = pos + rel;
        // Anchor to the next list item.
        let chunk_end = html[idx..]
            .find("widget-toc-episode-episodeTitle")
            .map_or(html.len(), |n| idx + n);
        let search_end = html[chunk_end..]
            .find("</li>")
            .map_or(html.len(), |n| chunk_end + n);
        let chunk = &html[idx..search_end];
        let title = chunk
            .find("widget-toc-episode-titleLabel")
            .and_then(|i| chunk[i..].find('>').map(|g| i + g + 1))
            .and_then(|start| {
                chunk[start..].find("</").map(|end| {
                    decode_entities(&strip_tags(&chunk[start..start + end]))
                        .trim()
                        .to_owned()
                })
            });
        let url = chunk
            .find("widget-toc-episode-episodeTitle")
            .and_then(|i| {
                let tag_start = chunk[..i].rfind('<').unwrap_or(i);
                let tag_end = chunk[i..].find('>').map(|g| i + g + 1)?;
                attr_value(&chunk[tag_start..tag_end], "href")
            })
            .map(|h| {
                if h.starts_with("http") {
                    h
                } else {
                    format!("https://kakuyomu.jp{h}")
                }
            });
        let update = chunk.find("<time").and_then(|i| {
            let tag_end = chunk[i..].find('>').map(|g| i + g + 1)?;
            let end = chunk[tag_end..].find("</time>").map(|c| tag_end + c)?;
            let text = decode_entities(&strip_tags(&chunk[tag_end..end]))
                .trim()
                .to_owned();
            if text.is_empty() { None } else { Some(text) }
        });
        episodes.push(episode_json(index, title, url, update, None));
        index += 1;
        pos = search_end.max(idx + 1);
    }
    Value::Array(episodes)
}

/// Parses a kakuyomu episode page into `{ title, bodyHtml }`.
pub fn kakuyomu_parse_episode(html: &str) -> Value {
    let title = find_between(html, "widget-episodeTitle", ">")
        .and_then(|_| html.find("widget-episodeTitle"))
        .and_then(|i| {
            let tag_end = html[i..].find('>').map(|g| i + g + 1)?;
            let end = html[tag_end..].find("</").map(|c| tag_end + c)?;
            Some(
                decode_entities(&strip_tags(&html[tag_end..end]))
                    .trim()
                    .to_owned(),
            )
        });
    let body = html
        .find("widget-episodeBody")
        .and_then(|i| {
            let tag_start = html[..i].rfind('<')?;
            let tag_end = html[i..].find('>').map(|g| i + g + 1)?;
            let close = html[tag_end..].find("</div>").map(|c| tag_end + c)?;
            let _ = tag_start;
            Some(html[tag_end..close].to_owned())
        })
        .unwrap_or_default();
    json!({"title": title, "bodyHtml": body})
}

fn nodes_to_novels(connection: &Value, apollo: &Value) -> Vec<Value> {
    let mut novels = Vec::new();
    if let Some(nodes) = connection.get("nodes").and_then(Value::as_array) {
        for node in nodes {
            if let Some(reference) = node.get("__ref").and_then(Value::as_str)
                && let Some(work) = apollo.get(reference)
            {
                novels.push(work_to_novel(work, apollo));
            }
        }
    }
    novels
}

fn find_root_connection<'a>(apollo: &'a Value, prefix: &str) -> Option<&'a Value> {
    let root = apollo.get("ROOT_QUERY")?.as_object()?;
    root.iter()
        .find(|(k, _)| k.starts_with(prefix))
        .map(|(_, v)| v)
}

/// Parses a kakuyomu search page into `{ allCount, novels }`.
pub fn kakuyomu_parse_search(html: &str) -> Result<Value, String> {
    let apollo = parse_apollo_state(html)?;
    let connection = find_root_connection(&apollo, "searchWorks(")
        .ok_or_else(|| "searchWorks not found".to_owned())?;
    let all_count = connection
        .get("totalCount")
        .and_then(Value::as_i64)
        .unwrap_or(0);
    Ok(json!({"allCount": all_count, "novels": nodes_to_novels(connection, &apollo)}))
}

/// Parses a kakuyomu ranking page into `{ hasNextPage, novels }`.
pub fn kakuyomu_parse_ranking(html: &str) -> Result<Value, String> {
    let apollo = parse_apollo_state(html)?;
    let connection = find_root_connection(&apollo, "rankedWorks(")
        .ok_or_else(|| "rankedWorks not found".to_owned())?;
    let has_next = connection
        .pointer("/pageInfo/hasNextPage")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    Ok(json!({"hasNextPage": has_next, "novels": nodes_to_novels(connection, &apollo)}))
}
