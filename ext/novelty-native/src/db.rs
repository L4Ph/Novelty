//! SQLite persistence (schema v20 compatible with the Flutter Drift database).

use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{Connection, Row, params};
use serde_json::{Value, json};

const NOVEL_COLUMNS: &str = "source, work_id, title, writer, user_id, story, novel_type, \"end\", genre_id, isr15, isbl, isgl, iszankoku, istensei, istenni, keyword, global_point, fav, review_count, rate_count, all_point, point_count, daily_point, weekly_point, monthly_point, quarter_point, yearly_point, general_all_no, novel_updated_at, cached_at, is_private";

const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS novels (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  title TEXT,
  writer TEXT,
  user_id INTEGER,
  story TEXT,
  novel_type INTEGER,
  "end" INTEGER,
  genre_id TEXT,
  isr15 INTEGER,
  isbl INTEGER,
  isgl INTEGER,
  iszankoku INTEGER,
  istensei INTEGER,
  istenni INTEGER,
  keyword TEXT,
  global_point INTEGER,
  fav INTEGER,
  review_count INTEGER,
  rate_count INTEGER,
  all_point INTEGER,
  point_count INTEGER,
  daily_point INTEGER,
  weekly_point INTEGER,
  monthly_point INTEGER,
  quarter_point INTEGER,
  yearly_point INTEGER,
  general_all_no INTEGER,
  novel_updated_at TEXT,
  cached_at INTEGER,
  is_private INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, work_id)
);
CREATE TABLE IF NOT EXISTS library_entries (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (source, work_id)
);
CREATE TABLE IF NOT EXISTS reading_history (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  last_episode_id INTEGER,
  viewed_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, work_id)
);
CREATE TABLE IF NOT EXISTS episode_list_entries (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  episode_id INTEGER NOT NULL,
  subtitle TEXT,
  url TEXT,
  published_at TEXT,
  revised_at TEXT,
  fetched_at INTEGER,
  PRIMARY KEY (source, work_id, episode_id)
);
CREATE TABLE IF NOT EXISTS episode_contents (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  episode_id INTEGER NOT NULL,
  content TEXT,
  fetched_at INTEGER,
  revised_at TEXT,
  PRIMARY KEY (source, work_id, episode_id)
);
CREATE TABLE IF NOT EXISTS preferences (
  key TEXT NOT NULL PRIMARY KEY,
  value TEXT NOT NULL
);
PRAGMA user_version = 20;
"#;

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
}

fn db_path() -> Result<PathBuf, String> {
    let dir = nsh_core::data_dir().ok_or_else(|| "data directory unavailable".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("novelty.db"))
}

fn open() -> Result<Connection, String> {
    let path = db_path()?;
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch(SCHEMA).map_err(|e| e.to_string())?;
    Ok(conn)
}

fn global() -> Result<&'static Mutex<Connection>, String> {
    static CONN: OnceLock<Mutex<Connection>> = OnceLock::new();
    if let Some(m) = CONN.get() {
        return Ok(m);
    }
    let conn = open()?;
    let _ = CONN.set(Mutex::new(conn));
    CONN.get().ok_or_else(|| "db not initialized".to_owned())
}

fn opt_i64(row: &Row<'_>, name: &str) -> Option<i64> {
    row.get::<_, Option<i64>>(name).ok().flatten()
}

fn opt_str(row: &Row<'_>, name: &str) -> Option<String> {
    row.get::<_, Option<String>>(name).ok().flatten()
}

fn row_to_novel(row: &Row<'_>) -> Value {
    json!({
        "source": opt_str(row, "source"),
        "workId": opt_str(row, "work_id"),
        "title": opt_str(row, "title"),
        "writer": opt_str(row, "writer"),
        "userId": opt_i64(row, "user_id"),
        "story": opt_str(row, "story"),
        "novelType": opt_i64(row, "novel_type"),
        "end": opt_i64(row, "end"),
        "genreId": opt_str(row, "genre_id"),
        "isr15": opt_i64(row, "isr15"),
        "isbl": opt_i64(row, "isbl"),
        "isgl": opt_i64(row, "isgl"),
        "iszankoku": opt_i64(row, "iszankoku"),
        "istensei": opt_i64(row, "istensei"),
        "istenni": opt_i64(row, "istenni"),
        "keyword": opt_str(row, "keyword"),
        "globalPoint": opt_i64(row, "global_point"),
        "fav": opt_i64(row, "fav"),
        "reviewCount": opt_i64(row, "review_count"),
        "rateCount": opt_i64(row, "rate_count"),
        "allPoint": opt_i64(row, "all_point"),
        "pointCount": opt_i64(row, "point_count"),
        "dailyPoint": opt_i64(row, "daily_point"),
        "weeklyPoint": opt_i64(row, "weekly_point"),
        "monthlyPoint": opt_i64(row, "monthly_point"),
        "quarterPoint": opt_i64(row, "quarter_point"),
        "yearlyPoint": opt_i64(row, "yearly_point"),
        "generalAllNo": opt_i64(row, "general_all_no"),
        "novelUpdatedAt": opt_str(row, "novel_updated_at"),
        "cachedAt": opt_i64(row, "cached_at"),
        "isPrivate": opt_i64(row, "is_private").unwrap_or(0) != 0,
    })
}

fn value_as_i64(v: &Value, key: &str) -> Option<i64> {
    v.get(key).and_then(|x| {
        x.as_i64()
            .or_else(|| x.as_str().and_then(|s| s.parse().ok()))
            .or_else(|| x.as_bool().map(i64::from))
    })
}

fn value_as_str(v: &Value, key: &str) -> Option<String> {
    v.get(key).and_then(Value::as_str).map(str::to_owned)
}

fn upsert_novel_conn(conn: &Connection, novel: &Value) -> Result<(), String> {
    let source = value_as_str(novel, "source").ok_or("novel.source missing")?;
    let work_id = value_as_str(novel, "workId").ok_or("novel.workId missing")?;
    let sql = format!(
        "INSERT INTO novels ({NOVEL_COLUMNS}) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26,?27,?28,?29,?30,?31)
         ON CONFLICT(source, work_id) DO UPDATE SET
           title=excluded.title, writer=excluded.writer, user_id=excluded.user_id,
           story=excluded.story, novel_type=excluded.novel_type, \"end\"=excluded.\"end\",
           genre_id=excluded.genre_id, isr15=excluded.isr15, isbl=excluded.isbl, isgl=excluded.isgl,
           iszankoku=excluded.iszankoku, istensei=excluded.istensei, istenni=excluded.istenni,
           keyword=excluded.keyword, global_point=excluded.global_point, fav=excluded.fav,
           review_count=excluded.review_count, rate_count=excluded.rate_count,
           all_point=excluded.all_point, point_count=excluded.point_count,
           daily_point=excluded.daily_point, weekly_point=excluded.weekly_point,
           monthly_point=excluded.monthly_point, quarter_point=excluded.quarter_point,
           yearly_point=excluded.yearly_point, general_all_no=excluded.general_all_no,
           novel_updated_at=excluded.novel_updated_at, cached_at=excluded.cached_at,
           is_private=excluded.is_private"
    );
    conn.execute(
        &sql,
        params![
            source,
            work_id,
            value_as_str(novel, "title"),
            value_as_str(novel, "writer"),
            value_as_i64(novel, "userId"),
            value_as_str(novel, "story"),
            value_as_i64(novel, "novelType"),
            value_as_i64(novel, "end"),
            value_as_str(novel, "genreId"),
            value_as_i64(novel, "isr15"),
            value_as_i64(novel, "isbl"),
            value_as_i64(novel, "isgl"),
            value_as_i64(novel, "iszankoku"),
            value_as_i64(novel, "istensei"),
            value_as_i64(novel, "istenni"),
            value_as_str(novel, "keyword"),
            value_as_i64(novel, "globalPoint"),
            value_as_i64(novel, "fav"),
            value_as_i64(novel, "reviewCount"),
            value_as_i64(novel, "rateCount"),
            value_as_i64(novel, "allPoint"),
            value_as_i64(novel, "pointCount"),
            value_as_i64(novel, "dailyPoint"),
            value_as_i64(novel, "weeklyPoint"),
            value_as_i64(novel, "monthlyPoint"),
            value_as_i64(novel, "quarterPoint"),
            value_as_i64(novel, "yearlyPoint"),
            value_as_i64(novel, "generalAllNo"),
            value_as_str(novel, "novelUpdatedAt"),
            value_as_i64(novel, "cachedAt"),
            value_as_i64(novel, "isPrivate").unwrap_or(0),
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn library() -> Result<String, String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let sql = format!(
        "SELECT n.{}, l.added_at, h.last_episode_id, h.viewed_at
         FROM library_entries l
         JOIN novels n ON n.source = l.source AND n.work_id = l.work_id
         LEFT JOIN reading_history h ON h.source = l.source AND h.work_id = l.work_id
         ORDER BY l.added_at DESC",
        NOVEL_COLUMNS.replace(", ", ", n.")
    );
    let mut stmt = guard.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            let mut novel = row_to_novel(row);
            if let Some(obj) = novel.as_object_mut() {
                obj.insert("addedAt".into(), json!(opt_i64(row, "added_at")));
                obj.insert(
                    "lastEpisodeId".into(),
                    json!(opt_i64(row, "last_episode_id")),
                );
                obj.insert("viewedAt".into(), json!(opt_i64(row, "viewed_at")));
            }
            Ok(novel)
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| e.to_string())?);
    }
    Ok(Value::Array(out).to_string())
}

pub fn history() -> Result<String, String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let sql = format!(
        "SELECT n.{}, h.last_episode_id, h.viewed_at, h.updated_at
         FROM reading_history h
         JOIN novels n ON n.source = h.source AND n.work_id = h.work_id
         ORDER BY h.viewed_at DESC",
        NOVEL_COLUMNS.replace(", ", ", n.")
    );
    let mut stmt = guard.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            let mut novel = row_to_novel(row);
            if let Some(obj) = novel.as_object_mut() {
                obj.insert(
                    "lastEpisodeId".into(),
                    json!(opt_i64(row, "last_episode_id")),
                );
                obj.insert("viewedAt".into(), json!(opt_i64(row, "viewed_at")));
                obj.insert("updatedAt".into(), json!(opt_i64(row, "updated_at")));
            }
            Ok(novel)
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| e.to_string())?);
    }
    Ok(Value::Array(out).to_string())
}

pub fn novel(source: &str, work_id: &str) -> Result<String, String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let sql = format!("SELECT {NOVEL_COLUMNS} FROM novels WHERE source = ?1 AND work_id = ?2");
    let mut stmt = guard.prepare(&sql).map_err(|e| e.to_string())?;
    let novel = stmt
        .query_row(params![source, work_id], |row| Ok(row_to_novel(row)))
        .ok();
    let mut episodes = Vec::new();
    let mut stmt = guard
        .prepare(
            "SELECT e.episode_id, e.subtitle, e.url, e.published_at, e.revised_at,
                    (c.content IS NOT NULL AND c.content != '') AS downloaded
             FROM episode_list_entries e
             LEFT JOIN episode_contents c
               ON c.source = e.source AND c.work_id = e.work_id AND c.episode_id = e.episode_id
             WHERE e.source = ?1 AND e.work_id = ?2
             ORDER BY e.episode_id ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![source, work_id], |row| {
            Ok(json!({
                "index": opt_i64(row, "episode_id"),
                "subtitle": opt_str(row, "subtitle"),
                "url": opt_str(row, "url"),
                "update": opt_str(row, "published_at"),
                "revised": opt_str(row, "revised_at"),
                "isDownloaded": opt_i64(row, "downloaded").unwrap_or(0) != 0,
            }))
        })
        .map_err(|e| e.to_string())?;
    for row in rows {
        episodes.push(row.map_err(|e| e.to_string())?);
    }
    let in_library: bool = guard
        .query_row(
            "SELECT COUNT(*) FROM library_entries WHERE source = ?1 AND work_id = ?2",
            params![source, work_id],
            |row| row.get::<_, i64>(0),
        )
        .map(|c| c > 0)
        .unwrap_or(false);
    Ok(json!({
        "novel": novel,
        "episodes": episodes,
        "inLibrary": in_library,
    })
    .to_string())
}

pub fn upsert_novel(novel_json: &str) -> Result<(), String> {
    let novel: Value = serde_json::from_str(novel_json).map_err(|e| e.to_string())?;
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    upsert_novel_conn(&guard, &novel)
}

pub fn set_toc(source: &str, work_id: &str, episodes_json: &str) -> Result<(), String> {
    let episodes: Vec<Value> = serde_json::from_str(episodes_json).map_err(|e| e.to_string())?;
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let now = now_ms();
    guard
        .execute(
            "DELETE FROM episode_list_entries WHERE source = ?1 AND work_id = ?2",
            params![source, work_id],
        )
        .map_err(|e| e.to_string())?;
    for ep in &episodes {
        let index = value_as_i64(ep, "index").unwrap_or(0);
        guard
            .execute(
                "INSERT OR REPLACE INTO episode_list_entries
                   (source, work_id, episode_id, subtitle, url, published_at, revised_at, fetched_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
                params![
                    source,
                    work_id,
                    index,
                    value_as_str(ep, "subtitle"),
                    value_as_str(ep, "url"),
                    value_as_str(ep, "update"),
                    value_as_str(ep, "revised"),
                    now,
                ],
            )
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn save_episode(
    source: &str,
    work_id: &str,
    episode_id: i64,
    content: &str,
    revised: Option<&str>,
) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let now = now_ms();
    guard
        .execute(
            "INSERT OR REPLACE INTO episode_contents
               (source, work_id, episode_id, content, fetched_at, revised_at)
             VALUES (?1,?2,?3,?4,?5,?6)",
            params![source, work_id, episode_id, content, now, revised],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn get_episode(source: &str, work_id: &str, episode_id: i64) -> Result<String, String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let content: Option<String> = guard
        .query_row(
            "SELECT content FROM episode_contents WHERE source = ?1 AND work_id = ?2 AND episode_id = ?3",
            params![source, work_id, episode_id],
            |row| row.get(0),
        )
        .ok()
        .flatten();
    let subtitle: Option<String> = guard
        .query_row(
            "SELECT subtitle FROM episode_list_entries WHERE source = ?1 AND work_id = ?2 AND episode_id = ?3",
            params![source, work_id, episode_id],
            |row| row.get(0),
        )
        .ok()
        .flatten();
    let url: Option<String> = guard
        .query_row(
            "SELECT url FROM episode_list_entries WHERE source = ?1 AND work_id = ?2 AND episode_id = ?3",
            params![source, work_id, episode_id],
            |row| row.get(0),
        )
        .ok()
        .flatten();
    Ok(json!({
        "content": content,
        "subtitle": subtitle,
        "url": url,
    })
    .to_string())
}

pub fn add_library(source: &str, work_id: &str) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    guard
        .execute(
            "INSERT OR IGNORE INTO library_entries (source, work_id, added_at) VALUES (?1, ?2, ?3)",
            params![source, work_id, now_ms()],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn remove_library(source: &str, work_id: &str) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    guard
        .execute(
            "DELETE FROM library_entries WHERE source = ?1 AND work_id = ?2",
            params![source, work_id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn add_history(source: &str, work_id: &str, episode_id: i64) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let now = now_ms();
    guard
        .execute(
            "INSERT INTO reading_history (source, work_id, last_episode_id, viewed_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?4)
             ON CONFLICT(source, work_id) DO UPDATE SET
               last_episode_id = excluded.last_episode_id,
               viewed_at = excluded.viewed_at,
               updated_at = excluded.updated_at",
            params![source, work_id, episode_id, now],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_history(source: &str, work_id: &str) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    guard
        .execute(
            "DELETE FROM reading_history WHERE source = ?1 AND work_id = ?2",
            params![source, work_id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_novel(source: &str, work_id: &str) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    for sql in [
        "DELETE FROM episode_contents WHERE source = ?1 AND work_id = ?2",
        "DELETE FROM episode_list_entries WHERE source = ?1 AND work_id = ?2",
        "DELETE FROM reading_history WHERE source = ?1 AND work_id = ?2",
        "DELETE FROM library_entries WHERE source = ?1 AND work_id = ?2",
        "DELETE FROM novels WHERE source = ?1 AND work_id = ?2",
    ] {
        guard
            .execute(sql, params![source, work_id])
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn delete_downloaded(source: &str, work_id: &str) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    guard
        .execute(
            "DELETE FROM episode_contents WHERE source = ?1 AND work_id = ?2",
            params![source, work_id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_episode_content(source: &str, work_id: &str, episode_id: i64) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    guard
        .execute(
            "DELETE FROM episode_contents WHERE source = ?1 AND work_id = ?2 AND episode_id = ?3",
            params![source, work_id, episode_id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn stats() -> Result<String, String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    let count = |sql: &str| -> i64 { guard.query_row(sql, [], |row| row.get(0)).unwrap_or(0) };
    let bytes: i64 = guard
        .query_row(
            "SELECT COALESCE(SUM(LENGTH(content)), 0) FROM episode_contents",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    Ok(json!({
        "novels": count("SELECT COUNT(*) FROM novels"),
        "library": count("SELECT COUNT(*) FROM library_entries"),
        "history": count("SELECT COUNT(*) FROM reading_history"),
        "contents": count("SELECT COUNT(*) FROM episode_contents"),
        "contentBytes": bytes,
    })
    .to_string())
}

pub fn pref_get(key: &str) -> Option<String> {
    let guard = global().ok()?.lock().ok()?;
    guard
        .query_row(
            "SELECT value FROM preferences WHERE key = ?1",
            params![key],
            |row| row.get(0),
        )
        .ok()
}

pub fn pref_set(key: &str, value: &str) -> Result<(), String> {
    let guard = global()?.lock().map_err(|e| e.to_string())?;
    guard
        .execute(
            "INSERT INTO preferences (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn memory() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(SCHEMA).unwrap();
        conn
    }

    #[test]
    fn schema_creates_all_tables() {
        let conn = memory();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN
                 ('novels','library_entries','reading_history','episode_list_entries','episode_contents','preferences')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(count, 6);
    }

    #[test]
    fn upsert_novel_roundtrips() {
        let conn = memory();
        let novel =
            json!({"source": "narou", "workId": "n1234ab", "title": "T", "generalAllNo": 3});
        upsert_novel_conn(&conn, &novel).unwrap();
        upsert_novel_conn(&conn, &novel).unwrap();
        let title: String = conn
            .query_row(
                "SELECT title FROM novels WHERE work_id='n1234ab'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(title, "T");
    }
}
