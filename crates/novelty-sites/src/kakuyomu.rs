//! Kakuyomu Next.js/Apollo HTML parsing.

use serde_json::{Value, json};

use crate::{attr_value, episode_json, find_between};
use novelty_content::{decode_entities, strip_tags};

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
/// # Errors
/// Returns an error message when the operation fails.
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
/// # Errors
/// Returns an error message when the operation fails.
pub fn kakuyomu_parse_first_episode(html: &str, work_id: &str) -> Result<String, String> {
    kakuyomu_first_episode_id(html, work_id)
}

/// Parses a kakuyomu episode sidebar HTML into episodes JSON.
#[must_use]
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
        episodes.push(episode_json(
            index,
            title.as_deref(),
            url.as_deref(),
            update.as_deref(),
            None,
        ));
        index += 1;
        pos = search_end.max(idx + 1);
    }
    Value::Array(episodes)
}

/// Parses a kakuyomu episode page into `{ title, bodyHtml }`.
#[must_use]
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
/// # Errors
/// Returns an error message when the operation fails.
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
/// # Errors
/// Returns an error message when the operation fails.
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
