//! Typed SQL queries (Reylo) and the JSON/domain operations over them.

use serde_json::{Value, json};
use sqlx::sqlite::SqlitePool;

use crate::{get_pool, now_ms, row_to_value, value_as_i64, value_as_str};

const NOVEL_SELECT: &str = "";

#[reylo::sql("
select n.source as source, n.work_id as work_id, n.title as title, n.writer as writer,
  n.user_id as user_id, n.story as story, n.novel_type as novel_type, n.\"end\" as \"end\",
  n.genre_id as genre_id, n.isr15 as isr15, n.isbl as isbl, n.isgl as isgl,
  n.iszankoku as iszankoku, n.istensei as istensei, n.istenni as istenni,
  n.keyword as keyword, n.global_point as global_point, n.fav as fav,
  n.review_count as review_count, n.rate_count as rate_count, n.all_point as all_point,
  n.point_count as point_count, n.daily_point as daily_point, n.weekly_point as weekly_point,
  n.monthly_point as monthly_point, n.quarter_point as quarter_point, n.yearly_point as yearly_point,
  n.general_all_no as general_all_no, n.novel_updated_at as novel_updated_at,
  n.cached_at as cached_at, n.is_private as is_private,
  l.added_at as added_at, h.last_episode_id as last_episode_id, h.viewed_at as viewed_at
from library_entries l
join novels n on n.source = l.source and n.work_id = l.work_id
left join reading_history h on h.source = l.source and h.work_id = l.work_id
order by l.added_at desc
")]
pub mod library_rows {}

#[reylo::sql("
select n.source as source, n.work_id as work_id, n.title as title, n.writer as writer,
  n.user_id as user_id, n.story as story, n.novel_type as novel_type, n.\"end\" as \"end\",
  n.genre_id as genre_id, n.isr15 as isr15, n.isbl as isbl, n.isgl as isgl,
  n.iszankoku as iszankoku, n.istensei as istensei, n.istenni as istenni,
  n.keyword as keyword, n.global_point as global_point, n.fav as fav,
  n.review_count as review_count, n.rate_count as rate_count, n.all_point as all_point,
  n.point_count as point_count, n.daily_point as daily_point, n.weekly_point as weekly_point,
  n.monthly_point as monthly_point, n.quarter_point as quarter_point, n.yearly_point as yearly_point,
  n.general_all_no as general_all_no, n.novel_updated_at as novel_updated_at,
  n.cached_at as cached_at, n.is_private as is_private,
  h.last_episode_id as last_episode_id, h.viewed_at as viewed_at, h.updated_at as updated_at
from reading_history h
join novels n on n.source = h.source and n.work_id = h.work_id
order by h.viewed_at desc
")]
pub mod history_rows {}

#[reylo::sql("
select n.source as source, n.work_id as work_id, n.title as title, n.writer as writer,
  n.user_id as user_id, n.story as story, n.novel_type as novel_type, n.\"end\" as \"end\",
  n.genre_id as genre_id, n.isr15 as isr15, n.isbl as isbl, n.isgl as isgl,
  n.iszankoku as iszankoku, n.istensei as istensei, n.istenni as istenni,
  n.keyword as keyword, n.global_point as global_point, n.fav as fav,
  n.review_count as review_count, n.rate_count as rate_count, n.all_point as all_point,
  n.point_count as point_count, n.daily_point as daily_point, n.weekly_point as weekly_point,
  n.monthly_point as monthly_point, n.quarter_point as quarter_point, n.yearly_point as yearly_point,
  n.general_all_no as general_all_no, n.novel_updated_at as novel_updated_at,
  n.cached_at as cached_at, n.is_private as is_private
from novels n where n.source = :source::text and n.work_id = :work_id::text
")]
pub mod novel_row {}

#[reylo::sql("
select n.source as source, n.work_id as work_id, n.title as title, n.writer as writer,
  n.user_id as user_id, n.story as story, n.novel_type as novel_type, n.\"end\" as \"end\",
  n.genre_id as genre_id, n.isr15 as isr15, n.isbl as isbl, n.isgl as isgl,
  n.iszankoku as iszankoku, n.istensei as istensei, n.istenni as istenni,
  n.keyword as keyword, n.global_point as global_point, n.fav as fav,
  n.review_count as review_count, n.rate_count as rate_count, n.all_point as all_point,
  n.point_count as point_count, n.daily_point as daily_point, n.weekly_point as weekly_point,
  n.monthly_point as monthly_point, n.quarter_point as quarter_point, n.yearly_point as yearly_point,
  n.general_all_no as general_all_no, n.novel_updated_at as novel_updated_at,
  n.cached_at as cached_at, n.is_private as is_private,
  l.added_at as added_at
from library_entries l
join novels n on n.source = l.source and n.work_id = l.work_id
where (n.title like :pattern::text escape '\\' or n.writer like :pattern::text escape '\\' or n.story like :pattern::text escape '\\')
order by l.added_at desc
")]
pub mod search_rows {}

#[reylo::sql("
select l.episode_id as episode_id, l.subtitle as subtitle, l.url as url,
  l.published_at as published_at, l.revised_at as revised_at,
  cast(case when c.content is not null and c.content not in ('[]', '{\"txt\":\"\",\"rb\":[]}') then 1 else 0 end as integer) as downloaded
from episode_list_entries l
left join episode_contents c on c.source = l.source and c.work_id = l.work_id and c.episode_id = l.episode_id
where l.source = :source::text and l.work_id = :work_id::text
order by l.episode_id asc
")]
pub mod episode_rows {}

#[reylo::sql(
    "select count(*) as count from library_entries where source = :source::text and work_id = :work_id::text"
)]
pub mod library_count {}

#[reylo::sql(
    "select last_episode_id as last_episode_id from reading_history where source = :source::text and work_id = :work_id::text"
)]
pub mod last_read_row {}

#[reylo::sql("
insert into novels (
  source, work_id, title, writer, user_id, story, novel_type, \"end\", genre_id,
  isr15, isbl, isgl, iszankoku, istensei, istenni, keyword, global_point, fav,
  review_count, rate_count, all_point, point_count, daily_point, weekly_point,
  monthly_point, quarter_point, yearly_point, general_all_no, novel_updated_at,
  cached_at, is_private
) values (
  :source::text, :work_id::text, :title::nullable(text), :writer::nullable(text),
  :user_id::nullable(integer), :story::nullable(text), :novel_type::nullable(integer),
  :end::nullable(integer), :genre_id::nullable(text), :isr15::nullable(integer),
  :isbl::nullable(integer), :isgl::nullable(integer), :iszankoku::nullable(integer),
  :istensei::nullable(integer), :istenni::nullable(integer), :keyword::nullable(text),
  :global_point::nullable(integer), :fav::nullable(integer), :review_count::nullable(integer),
  :rate_count::nullable(integer), :all_point::nullable(integer), :point_count::nullable(integer),
  :daily_point::nullable(integer), :weekly_point::nullable(integer), :monthly_point::nullable(integer),
  :quarter_point::nullable(integer), :yearly_point::nullable(integer), :general_all_no::nullable(integer),
  :novel_updated_at::nullable(text), :cached_at::nullable(integer), :is_private::integer
)
on conflict(source, work_id) do update set
  title = excluded.title, writer = excluded.writer, user_id = excluded.user_id,
  story = excluded.story, novel_type = excluded.novel_type, \"end\" = excluded.\"end\",
  genre_id = excluded.genre_id, isr15 = excluded.isr15, isbl = excluded.isbl, isgl = excluded.isgl,
  iszankoku = excluded.iszankoku, istensei = excluded.istensei, istenni = excluded.istenni,
  keyword = excluded.keyword, global_point = excluded.global_point, fav = excluded.fav,
  review_count = excluded.review_count, rate_count = excluded.rate_count,
  all_point = excluded.all_point, point_count = excluded.point_count,
  daily_point = excluded.daily_point, weekly_point = excluded.weekly_point,
  monthly_point = excluded.monthly_point, quarter_point = excluded.quarter_point,
  yearly_point = excluded.yearly_point, general_all_no = excluded.general_all_no,
  novel_updated_at = excluded.novel_updated_at, cached_at = excluded.cached_at,
  is_private = excluded.is_private
")]
pub mod upsert_novel_stmt {}

#[reylo::sql(
    "
insert into novels (source, work_id, is_private, cached_at)
values (:source::text, :work_id::text, 1, :cached_at::integer)
on conflict(source, work_id) do update set is_private = 1, cached_at = excluded.cached_at
"
)]
pub mod mark_private_stmt {}

#[reylo::sql("
insert into episode_list_entries (source, work_id, episode_id, subtitle, url, published_at, revised_at, fetched_at)
values (:source::text, :work_id::text, :episode_id::integer, :subtitle::nullable(text),
  :url::nullable(text), :published_at::nullable(text), :revised_at::nullable(text), :fetched_at::integer)
on conflict(source, work_id, episode_id) do update set
  subtitle = coalesce(excluded.subtitle, episode_list_entries.subtitle),
  url = coalesce(excluded.url, episode_list_entries.url),
  published_at = coalesce(excluded.published_at, episode_list_entries.published_at),
  revised_at = coalesce(excluded.revised_at, episode_list_entries.revised_at),
  fetched_at = excluded.fetched_at
")]
pub mod upsert_toc_entry {}

#[reylo::sql("
insert into episode_list_entries (source, work_id, episode_id, subtitle, url, published_at, revised_at)
values (:source::text, :work_id::text, :episode_id::integer, :subtitle::nullable(text),
  :url::nullable(text), :published_at::nullable(text), :revised_at::nullable(text))
on conflict(source, work_id, episode_id) do update set
  subtitle = coalesce(excluded.subtitle, episode_list_entries.subtitle),
  url = coalesce(excluded.url, episode_list_entries.url),
  published_at = coalesce(excluded.published_at, episode_list_entries.published_at),
  revised_at = coalesce(excluded.revised_at, episode_list_entries.revised_at)
")]
pub mod upsert_episode_meta {}

#[reylo::sql(
    "
insert into episode_contents (source, work_id, episode_id, content, fetched_at, revised_at)
values (:source::text, :work_id::text, :episode_id::integer, :content::text,
  :fetched_at::integer, :revised_at::nullable(text))
on conflict(source, work_id, episode_id) do update set
  content = excluded.content,
  fetched_at = excluded.fetched_at,
  revised_at = coalesce(excluded.revised_at, episode_contents.revised_at)
"
)]
pub mod upsert_episode_content {}

#[reylo::sql("
select c.content as content, l.subtitle as subtitle, l.url as url,
  coalesce(c.revised_at, l.revised_at) as revised_at, c.fetched_at as fetched_at
from episode_list_entries l
left join episode_contents c on c.source = l.source and c.work_id = l.work_id and c.episode_id = l.episode_id
where l.source = :source::text and l.work_id = :work_id::text and l.episode_id = :episode_id::integer
")]
pub mod get_episode_row {}

#[reylo::sql(
    "
select url as url from episode_list_entries
where source = :source::text and work_id = :work_id::text and episode_id = :episode_id::integer
"
)]
pub mod episode_url_row {}

#[reylo::sql(
    "
insert or ignore into library_entries (source, work_id, added_at)
values (:source::text, :work_id::text, :added_at::integer)
"
)]
pub mod add_library_stmt {}

#[reylo::sql(
    "delete from library_entries where source = :source::text and work_id = :work_id::text"
)]
pub mod remove_library_stmt {}

#[reylo::sql(
    "update episode_contents set content = null where source = :source::text and work_id = :work_id::text"
)]
pub mod clear_downloaded_novel {}

#[reylo::sql(
    "update episode_contents set content = null where source = :source::text and work_id = :work_id::text and episode_id = :episode_id::integer"
)]
pub mod clear_episode_content {}

#[reylo::sql("
insert into reading_history (source, work_id, last_episode_id, viewed_at, updated_at)
values (:source::text, :work_id::text, :episode_id::integer, :viewed_at::integer, :viewed_at::integer)
on conflict(source, work_id) do update set
  last_episode_id = excluded.last_episode_id,
  viewed_at = excluded.viewed_at,
  updated_at = excluded.updated_at
")]
pub mod add_history_stmt {}

#[reylo::sql(
    "delete from reading_history where source = :source::text and work_id = :work_id::text"
)]
pub mod delete_history_stmt {}

#[reylo::sql(
    "delete from episode_contents where source = :source::text and work_id = :work_id::text"
)]
pub mod delete_novel_contents {}

#[reylo::sql(
    "delete from episode_list_entries where source = :source::text and work_id = :work_id::text"
)]
pub mod delete_novel_toc {}

#[reylo::sql(
    "delete from reading_history where source = :source::text and work_id = :work_id::text"
)]
pub mod delete_novel_history {}

#[reylo::sql(
    "delete from library_entries where source = :source::text and work_id = :work_id::text"
)]
pub mod delete_novel_library {}

#[reylo::sql("delete from novels where source = :source::text and work_id = :work_id::text")]
pub mod delete_novel_row {}

#[reylo::sql(
    "
select
  (select count(*) from novels) as novels,
  (select count(*) from library_entries) as library,
  (select count(*) from reading_history) as history,
  (select count(*) from episode_contents) as contents,
  (select coalesce(sum(length(content)), 0) from episode_contents) as content_bytes
"
)]
pub mod stats_row {}

#[reylo::sql("
select e.source as source, e.work_id as work_id,
  cast(count(case when e.content is not null and e.content not in ('[]', '{\"txt\":\"\",\"rb\":[]}') then 1 end) as integer) as success_count,
  cast(count(case when e.content in ('[]', '{\"txt\":\"\",\"rb\":[]}') then 1 end) as integer) as failure_count,
  n.title as title, n.writer as writer, n.novel_type as novel_type, n.\"end\" as \"end\",
  n.genre_id as genre_id, n.all_point as all_point, n.general_all_no as general_all_no
from episode_contents e
join novels n on e.source = n.source and e.work_id = n.work_id
where e.content is not null
group by e.source, e.work_id
")]
pub mod download_summary_rows {}

#[reylo::sql("select value as value from preferences where key = :key::text")]
pub mod pref_get_row {}

#[reylo::sql(
    "
insert into preferences (key, value) values (:key::text, :value::text)
on conflict(key) do update set value = excluded.value
"
)]
pub mod pref_set_stmt {}

// ---------------------------------------------------------------- operations

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn library() -> Result<String, String> {
    let pool = get_pool()?;
    let rows = library_rows::Query.run(&pool).await.map_err(err)?;
    let out: Vec<Value> = rows.iter().map(row_to_value).collect();
    Ok(Value::Array(out).to_string())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn library_search(query: &str) -> Result<String, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok("[]".to_owned());
    }
    let escaped = trimmed
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    let pattern = format!("%{escaped}%");
    let pool = get_pool()?;
    let rows = search_rows::Query { pattern: &pattern }
        .run(&pool)
        .await
        .map_err(err)?;
    let out: Vec<Value> = rows.iter().map(row_to_value).collect();
    Ok(Value::Array(out).to_string())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn history() -> Result<String, String> {
    let pool = get_pool()?;
    let rows = history_rows::Query.run(&pool).await.map_err(err)?;
    let out: Vec<Value> = rows.iter().map(row_to_value).collect();
    Ok(Value::Array(out).to_string())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn novel(source: &str, work_id: &str) -> Result<String, String> {
    let pool = get_pool()?;
    let novel = novel_row::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?
        .map(|row| row_to_value(&row));
    let episode_rows = episode_rows::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    let episodes: Vec<Value> = episode_rows
        .iter()
        .map(|row| {
            json!({
                "index": row.episode_id,
                "subtitle": row.subtitle,
                "url": row.url,
                "update": row.published_at,
                "revised": row.revised_at,
                "isDownloaded": row.downloaded != 0,
            })
        })
        .collect();
    let count = library_count::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?
        .count;
    let last_read = last_read_row::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?
        .and_then(|row| row.last_episode_id);
    Ok(json!({
        "novel": novel,
        "episodes": episodes,
        "inLibrary": count > 0,
        "lastReadEpisode": last_read,
    })
    .to_string())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn upsert_novel(novel_json: &str) -> Result<(), String> {
    let novel: Value = serde_json::from_str(novel_json).map_err(err)?;
    let source = value_as_str(&novel, "source").ok_or("novel.source missing")?;
    let work_id = value_as_str(&novel, "workId").ok_or("novel.workId missing")?;
    let title = value_as_str(&novel, "title");
    let writer = value_as_str(&novel, "writer");
    let story = value_as_str(&novel, "story");
    let genre_id = value_as_str(&novel, "genreId");
    let keyword = value_as_str(&novel, "keyword");
    let novel_updated_at = value_as_str(&novel, "novelUpdatedAt");
    let pool = get_pool()?;
    upsert_novel_stmt::Query {
        source: &source,
        work_id: &work_id,
        title: title.as_deref(),
        writer: writer.as_deref(),
        user_id: value_as_i64(&novel, "userId"),
        story: story.as_deref(),
        novel_type: value_as_i64(&novel, "novelType"),
        end: value_as_i64(&novel, "end"),
        genre_id: genre_id.as_deref(),
        isr15: value_as_i64(&novel, "isr15"),
        isbl: value_as_i64(&novel, "isbl"),
        isgl: value_as_i64(&novel, "isgl"),
        iszankoku: value_as_i64(&novel, "iszankoku"),
        istensei: value_as_i64(&novel, "istensei"),
        istenni: value_as_i64(&novel, "istenni"),
        keyword: keyword.as_deref(),
        global_point: value_as_i64(&novel, "globalPoint"),
        fav: value_as_i64(&novel, "fav"),
        review_count: value_as_i64(&novel, "reviewCount"),
        rate_count: value_as_i64(&novel, "rateCount"),
        all_point: value_as_i64(&novel, "allPoint"),
        point_count: value_as_i64(&novel, "pointCount"),
        daily_point: value_as_i64(&novel, "dailyPoint"),
        weekly_point: value_as_i64(&novel, "weeklyPoint"),
        monthly_point: value_as_i64(&novel, "monthlyPoint"),
        quarter_point: value_as_i64(&novel, "quarterPoint"),
        yearly_point: value_as_i64(&novel, "yearlyPoint"),
        general_all_no: value_as_i64(&novel, "generalAllNo"),
        novel_updated_at: novel_updated_at.as_deref(),
        cached_at: value_as_i64(&novel, "cachedAt"),
        is_private: value_as_i64(&novel, "isPrivate").unwrap_or(0),
    }
    .run(&pool)
    .await
    .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn mark_private(source: &str, work_id: &str) -> Result<(), String> {
    let pool = get_pool()?;
    mark_private_stmt::Query {
        source,
        work_id,
        cached_at: now_ms(),
    }
    .run(&pool)
    .await
    .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn set_toc(source: &str, work_id: &str, episodes_json: &str) -> Result<(), String> {
    let episodes: Vec<Value> = serde_json::from_str(episodes_json).map_err(err)?;
    let now = now_ms();
    let pool = get_pool()?;
    for ep in &episodes {
        let index = value_as_i64(ep, "index").unwrap_or(0);
        let subtitle = value_as_str(ep, "subtitle");
        let url = value_as_str(ep, "url");
        let update = value_as_str(ep, "update");
        let revised = value_as_str(ep, "revised");
        upsert_toc_entry::Query {
            source,
            work_id,
            episode_id: index,
            subtitle: subtitle.as_deref(),
            url: url.as_deref(),
            published_at: update.as_deref(),
            revised_at: revised.as_deref(),
            fetched_at: now,
        }
        .run(&pool)
        .await
        .map_err(err)?;
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
/// # Errors
/// Returns an error message when the operation fails.
pub async fn save_episode(
    source: &str,
    work_id: &str,
    episode_id: i64,
    content: &str,
    revised: Option<&str>,
    subtitle: Option<&str>,
    url: Option<&str>,
    published_at: Option<&str>,
) -> Result<(), String> {
    let now = now_ms();
    let pool = get_pool()?;
    upsert_episode_meta::Query {
        source,
        work_id,
        episode_id,
        subtitle,
        url,
        published_at,
        revised_at: revised,
    }
    .run(&pool)
    .await
    .map_err(err)?;
    upsert_episode_content::Query {
        source,
        work_id,
        episode_id,
        content,
        fetched_at: now,
        revised_at: revised,
    }
    .run(&pool)
    .await
    .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn get_episode(source: &str, work_id: &str, episode_id: i64) -> Result<String, String> {
    let pool = get_pool()?;
    let row = get_episode_row::Query {
        source,
        work_id,
        episode_id,
    }
    .run(&pool)
    .await
    .map_err(err)?;
    Ok(match row {
        Some(row) => json!({
            "content": row.content,
            "subtitle": row.subtitle,
            "url": row.url,
            "revisedAt": row.revised_at,
            "fetchedAt": row.fetched_at,
        })
        .to_string(),
        None => json!({
            "content": null, "subtitle": null, "url": null, "revisedAt": null, "fetchedAt": null
        })
        .to_string(),
    })
}

pub async fn episode_url(source: &str, work_id: &str, episode_id: i64) -> Option<String> {
    let pool = get_pool().ok()?;
    episode_url_row::Query {
        source,
        work_id,
        episode_id,
    }
    .run(&pool)
    .await
    .ok()
    .flatten()
    .and_then(|row| row.url)
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn add_library(source: &str, work_id: &str) -> Result<(), String> {
    let pool = get_pool()?;
    add_library_stmt::Query {
        source,
        work_id,
        added_at: now_ms(),
    }
    .run(&pool)
    .await
    .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn remove_library(
    source: &str,
    work_id: &str,
    delete_downloads: bool,
) -> Result<(), String> {
    let pool = get_pool()?;
    remove_library_stmt::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    if delete_downloads {
        clear_downloaded_novel::Query { source, work_id }
            .run(&pool)
            .await
            .map_err(err)?;
    }
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn add_history(source: &str, work_id: &str, episode_id: i64) -> Result<(), String> {
    let pool = get_pool()?;
    add_history_stmt::Query {
        source,
        work_id,
        episode_id,
        viewed_at: now_ms(),
    }
    .run(&pool)
    .await
    .map_err(err)?;
    Ok(())
}

pub async fn last_read_episode(source: &str, work_id: &str) -> Option<i64> {
    let pool = get_pool().ok()?;
    last_read_row::Query { source, work_id }
        .run(&pool)
        .await
        .ok()
        .flatten()
        .and_then(|row| row.last_episode_id)
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn delete_history(source: &str, work_id: &str) -> Result<(), String> {
    let pool = get_pool()?;
    delete_history_stmt::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn delete_novel(source: &str, work_id: &str) -> Result<(), String> {
    let pool = get_pool()?;
    delete_novel_contents::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    delete_novel_toc::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    delete_novel_history::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    delete_novel_library::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    delete_novel_row::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn delete_downloaded(source: &str, work_id: &str) -> Result<(), String> {
    let pool = get_pool()?;
    clear_downloaded_novel::Query { source, work_id }
        .run(&pool)
        .await
        .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn delete_episode_content(
    source: &str,
    work_id: &str,
    episode_id: i64,
) -> Result<(), String> {
    let pool = get_pool()?;
    clear_episode_content::Query {
        source,
        work_id,
        episode_id,
    }
    .run(&pool)
    .await
    .map_err(err)?;
    Ok(())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn stats() -> Result<String, String> {
    let pool = get_pool()?;
    let row = stats_row::Query.run(&pool).await.map_err(err)?;
    Ok(json!({
        "novels": row.novels,
        "library": row.library,
        "history": row.history,
        "contents": row.contents,
        "contentBytes": row.content_bytes,
    })
    .to_string())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn download_summaries(status: i64) -> Result<String, String> {
    let pool = get_pool()?;
    let rows = download_summary_rows::Query.run(&pool).await.map_err(err)?;
    let mut out = Vec::new();
    for row in rows {
        let Some(total) = row.general_all_no else {
            continue;
        };
        let downloaded = row.success_count + row.failure_count;
        let row_status = if total > 0 && downloaded >= total {
            2
        } else {
            1
        };
        if row_status != status {
            continue;
        }
        let novel = json!({
            "source": row.source,
            "workId": row.work_id,
            "title": row.title,
            "writer": row.writer,
            "novelType": row.novel_type,
            "end": row.end,
            "genreId": row.genre_id,
            "allPoint": row.all_point,
            "generalAllNo": row.general_all_no,
        });
        out.push(json!({
            "source": row.source,
            "workId": row.work_id,
            "successCount": row.success_count,
            "failureCount": row.failure_count,
            "totalEpisodes": total,
            "novel": novel,
        }));
    }
    Ok(Value::Array(out).to_string())
}

pub async fn pref_get(key: &str) -> Option<String> {
    let pool = get_pool().ok()?;
    pref_get_row::Query { key }
        .run(&pool)
        .await
        .ok()
        .flatten()
        .map(|row| row.value)
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn pref_set(key: &str, value: &str) -> Result<(), String> {
    let pool = get_pool()?;
    pref_set_stmt::Query { key, value }
        .run(&pool)
        .await
        .map_err(err)?;
    Ok(())
}

#[allow(dead_code)]
const fn _keep(pool: &SqlitePool) -> &SqlitePool {
    pool
}

#[allow(dead_code)]
const fn _unused(_: &str) -> &'static str {
    NOVEL_SELECT
}
