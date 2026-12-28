//! SQLite persistence (schema v20, compatible with the Flutter Drift database).
//!
//! Queries are typed at compile time by Reylo (`reylo::sql` modules) against the
//! schema in `reylo/schema.sql` and executed on sqlx's SQLite driver.

#![allow(clippy::derive_partial_eq_without_eq)]

pub mod backup;
pub mod migrations;
pub mod queries;

use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool, SqlitePoolOptions};

pub const CURRENT_SCHEMA_VERSION: i64 = 20;

pub(crate) const SCHEMA: &str = include_str!("../reylo/schema.sql");

static POOL: OnceLock<Mutex<Option<SqlitePool>>> = OnceLock::new();
static ERROR: Mutex<Option<String>> = Mutex::new(None);

fn pool_slot() -> &'static Mutex<Option<SqlitePool>> {
    POOL.get_or_init(|| Mutex::new(None))
}

#[cfg(test)]
pub(crate) fn install_pool(pool: SqlitePool) {
    if let Ok(mut slot) = pool_slot().lock() {
        *slot = Some(pool);
    }
}

pub(crate) fn get_pool() -> Result<SqlitePool, String> {
    let slot = pool_slot().lock().map_err(|e| e.to_string())?;
    slot.clone().ok_or_else(|| "database not opened".to_owned())
}

pub(crate) fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
}

/// # Errors
/// Returns an error message when the operation fails.
pub fn db_path() -> Result<PathBuf, String> {
    let dir = nsh_core::data_dir().ok_or_else(|| "data directory unavailable".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("novelty.db"))
}

/// The app's directory on Android, where the Flutter app before this one left its files.
fn app_dir() -> Option<PathBuf> {
    let dir = nsh_core::data_dir()?;
    Some(dir.parent()?.parent()?.parent()?.to_path_buf())
}

/// Takes the Flutter app's database over. One cut short must not pass for it at the next start.
fn copy_flutter_database(app: &Path, path: &Path) -> Result<(), String> {
    let old = app.join("app_flutter").join("novelty.db");
    if !old.exists() {
        return Ok(());
    }
    let part = path.with_extension("part");
    std::fs::copy(old, &part)
        .and_then(|_| std::fs::rename(&part, path))
        .map_err(|e| e.to_string())
}

/// What Flutter's `shared_preferences` puts before a number with a fraction, which it saves as text.
const FLUTTER_DOUBLE: &str = "VGhpcyBpcyB0aGUgcHJlZml4IGZvciBEb3VibGUu";

/// The Flutter app's settings, which it kept outside its database, under the names used here.
fn flutter_settings(xml: &str) -> Vec<(&str, &str)> {
    xml.split("name=\"flutter.")
        .skip(1)
        .filter_map(|entry| {
            let (key, rest) = entry.split_once('"')?;
            let value = if let Some(text) = rest.strip_prefix('>') {
                let text = text.split_once("</")?.0;
                text.strip_prefix(FLUTTER_DOUBLE).unwrap_or(text)
            } else {
                rest.split_once("value=\"")?.1.split_once('"')?.0
            };
            Some((key, value))
        })
        .collect()
}

fn error_report_path() -> Option<PathBuf> {
    nsh_core::data_dir().map(|d| d.join("migration_error.json"))
}

fn write_migration_error(report: &Value) {
    if let Some(path) = error_report_path() {
        let _ = std::fs::write(path, report.to_string());
    }
    let mut slot = ERROR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    *slot = Some(report.to_string());
}

fn clear_migration_error() {
    if let Some(path) = error_report_path() {
        let _ = std::fs::remove_file(path);
    }
    let mut slot = ERROR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    *slot = None;
}

pub fn migration_error() -> Option<String> {
    if let Ok(slot) = ERROR.lock()
        && let Some(report) = slot.clone()
    {
        return Some(report);
    }
    error_report_path()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .filter(|s| !s.is_empty())
}

#[must_use]
pub fn error_report_path_string() -> Option<String> {
    error_report_path().map(|p| p.to_string_lossy().into_owned())
}

pub(crate) async fn table_exists(pool: &SqlitePool, name: &str) -> bool {
    sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name = ?",
    )
    .bind(name)
    .fetch_one(pool)
    .await
    .is_ok_and(|c| c > 0)
}

pub(crate) async fn user_version(pool: &SqlitePool) -> Result<i64, String> {
    sqlx::query_scalar::<_, i64>("PRAGMA user_version")
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())
}

pub(crate) async fn set_user_version(pool: &SqlitePool, version: i64) -> Result<(), String> {
    sqlx::raw_sql(sqlx::AssertSqlSafe(format!(
        "PRAGMA user_version = {version}"
    )))
    .execute(pool)
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Migrates an open pool to v20 (writing a migration error report on failure)
/// and ensures the app-owned tables exist.
pub(crate) async fn migrate_and_ensure(
    pool: &SqlitePool,
    path: &std::path::Path,
) -> Result<(), String> {
    let version = user_version(pool).await?;
    let tables_exist =
        table_exists(pool, "novels").await || table_exists(pool, "library_novels").await;
    if version > CURRENT_SCHEMA_VERSION {
        return Err(format!(
            "このデータベースは新しいバージョンのアプリで作成されています（v{version}、現在は v{CURRENT_SCHEMA_VERSION}）"
        ));
    }
    if version == 0 && !tables_exist {
        sqlx::raw_sql(SCHEMA)
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;
        set_user_version(pool, CURRENT_SCHEMA_VERSION).await?;
    } else if version < CURRENT_SCHEMA_VERSION {
        if let Err((step, message)) = migrations::migrate(pool, version).await {
            let report = json!({
                "formatVersion": 1,
                "timestamp": now_ms(),
                "schemaVersionBefore": version,
                "schemaVersionAfter": CURRENT_SCHEMA_VERSION,
                "failedStep": step,
                "errorMessage": message,
                "dbFilePath": path.file_name().and_then(|s| s.to_str()),
            });
            write_migration_error(&report);
            return Err(message);
        }
        set_user_version(pool, CURRENT_SCHEMA_VERSION).await?;
        clear_migration_error();
    }
    sqlx::raw_sql(SCHEMA)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Opens (or reopens) the app database, migrating the legacy Flutter database
/// and older schemas up to v20.
/// # Errors
/// Returns an error message when the operation fails.
pub async fn open_default() -> Result<(), String> {
    let path = db_path()?;
    let flutter = if path.exists() { None } else { app_dir() };
    if let Some(app) = &flutter {
        copy_flutter_database(app, &path)?;
    }
    let options = SqliteConnectOptions::new()
        .filename(&path)
        .create_if_missing(true);
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .map_err(|e| e.to_string())?;

    if let Err(e) = migrate_and_ensure(&pool, &path).await {
        pool.close().await;
        return Err(e);
    }
    let settings = flutter.and_then(|app| {
        std::fs::read_to_string(app.join("shared_prefs/FlutterSharedPreferences.xml")).ok()
    });
    for (key, value) in flutter_settings(settings.as_deref().unwrap_or_default()) {
        // A setting that cannot be kept is set again by hand; the works must open.
        let _ = queries::pref_set_stmt::Query { key, value }
            .run(&pool)
            .await;
    }

    let old = {
        let mut slot = pool_slot().lock().map_err(|e| e.to_string())?;
        slot.replace(pool)
    };
    if let Some(old) = old {
        old.close().await;
    }
    Ok(())
}

/// Closes the open pool (used when swapping the database file).
pub(crate) async fn close_pool() {
    let old = pool_slot()
        .lock()
        .map_or_else(|_| None, |mut slot| slot.take());
    if let Some(old) = old {
        old.close().await;
    }
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn retry_open() -> Result<(), String> {
    close_pool().await;
    open_default().await
}

// ---------------------------------------------------------------- JSON helpers

pub(crate) fn value_as_i64(v: &Value, key: &str) -> Option<i64> {
    v.get(key).and_then(|x| {
        x.as_i64()
            .or_else(|| x.as_str().and_then(|s| s.parse().ok()))
            .or_else(|| x.as_bool().map(i64::from))
    })
}

pub(crate) fn value_as_str(v: &Value, key: &str) -> Option<String> {
    v.get(key).and_then(Value::as_str).map(str::to_owned)
}

/// Converts `snake_case` object keys to camelCase recursively (for TSX models).
pub(crate) fn camelize(value: Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut out = serde_json::Map::new();
            for (k, v) in map {
                let mut camel = String::with_capacity(k.len());
                let mut upper = false;
                for ch in k.chars() {
                    if ch == '_' {
                        upper = true;
                    } else if upper {
                        camel.extend(ch.to_uppercase());
                        upper = false;
                    } else {
                        camel.push(ch);
                    }
                }
                out.insert(camel, camelize(v));
            }
            Value::Object(out)
        }
        Value::Array(items) => Value::Array(items.into_iter().map(camelize).collect()),
        other => other,
    }
}

pub(crate) fn row_to_value<T: serde::Serialize>(row: &T) -> Value {
    camelize(serde_json::to_value(row).unwrap_or(Value::Null))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_flutter_app_s_settings_are_read() {
        let xml = r#"<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="flutter.is_vertical" value="true" />
    <string name="flutter.font_size">VGhpcyBpcyB0aGUgcHJlZml4IGZvciBEb3VibGUu18.5</string>
    <string name="flutter.empty"></string>
    <long name="flutter.theme_mode" value="2" />
</map>"#;
        let expected = [
            ("is_vertical", "true"),
            ("font_size", "18.5"),
            ("empty", ""),
            ("theme_mode", "2"),
        ];
        assert_eq!(flutter_settings(xml), expected);
        assert_eq!(flutter_settings("<map />"), []);
    }

    #[test]
    fn camelize_converts_nested_keys() {
        let v = json!({"work_id": "n1", "items": [{"last_episode_id": 2}]});
        assert_eq!(
            camelize(v),
            json!({"workId": "n1", "items": [{"lastEpisodeId": 2}]})
        );
    }
}

#[cfg(test)]
mod db_tests {
    use super::*;
    use crate::queries;

    async fn memory_pool() -> SqlitePool {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::raw_sql(SCHEMA).execute(&pool).await.unwrap();
        set_user_version(&pool, 20).await.unwrap();
        install_pool(pool.clone());
        pool
    }

    #[tokio::test]
    async fn library_novel_episode_history_roundtrip() {
        let _pool = memory_pool().await;
        queries::upsert_novel(r#"{"source":"narou","workId":"n1234ab","title":"T","writer":"W","generalAllNo":2,"allPoint":1200}"#)
            .await
            .unwrap();
        queries::add_library("narou", "n1234ab").await.unwrap();
        queries::set_toc("narou", "n1234ab", r#"[{"index":1,"subtitle":"一話","url":"https://example/1"},{"index":2,"subtitle":"二話"}]"#)
            .await
            .unwrap();
        queries::save_episode(
            "narou",
            "n1234ab",
            1,
            r#"{"txt":"本文","rb":[]}"#,
            None,
            Some("一話"),
            None,
            None,
        )
        .await
        .unwrap();
        // What a failed download used to leave: an episode without a body is not a saved one.
        let empty = r#"{"txt":"","rb":[]}"#;
        queries::save_episode("narou", "n1234ab", 2, empty, None, None, None, None)
            .await
            .unwrap();
        queries::add_history("narou", "n1234ab", 2).await.unwrap();

        let library: Value = serde_json::from_str(&queries::library().await.unwrap()).unwrap();
        assert_eq!(library.as_array().unwrap().len(), 1);
        assert_eq!(library[0]["title"], "T");
        assert_eq!(library[0]["workId"], "n1234ab");
        assert_eq!(library[0]["lastEpisodeId"], 2);

        let detail: Value =
            serde_json::from_str(&queries::novel("narou", "n1234ab").await.unwrap()).unwrap();
        assert_eq!(detail["inLibrary"], true);
        assert_eq!(detail["lastReadEpisode"], 2);
        assert_eq!(detail["episodes"].as_array().unwrap().len(), 2);
        assert_eq!(detail["episodes"][0]["isDownloaded"], true);
        assert_eq!(detail["episodes"][1]["isDownloaded"], false);

        let ep: Value =
            serde_json::from_str(&queries::get_episode("narou", "n1234ab", 1).await.unwrap())
                .unwrap();
        assert_eq!(ep["content"], r#"{"txt":"本文","rb":[]}"#);

        let history: Value = serde_json::from_str(&queries::history().await.unwrap()).unwrap();
        assert_eq!(history[0]["workId"], "n1234ab");

        let search: Value =
            serde_json::from_str(&queries::library_search("T").await.unwrap()).unwrap();
        assert_eq!(search.as_array().unwrap().len(), 1);

        let downloads: Value =
            serde_json::from_str(&queries::download_summaries(1).await.unwrap()).unwrap();
        assert_eq!(downloads.as_array().unwrap().len(), 1);
        assert_eq!(downloads[0]["successCount"], 1);
        let stats: Value = serde_json::from_str(&queries::stats().await.unwrap()).unwrap();
        assert_eq!(stats["contents"], 1);

        queries::remove_library("narou", "n1234ab", true)
            .await
            .unwrap();
        let detail: Value =
            serde_json::from_str(&queries::novel("narou", "n1234ab").await.unwrap()).unwrap();
        assert_eq!(detail["inLibrary"], false);
        assert_eq!(detail["episodes"][0]["isDownloaded"], false);

        queries::pref_set("font_size", "18").await.unwrap();
        assert_eq!(queries::pref_get("font_size").await.as_deref(), Some("18"));
    }

    #[tokio::test]
    async fn v19_database_migrates_to_v20_keeping_rows() {
        let dir = std::env::temp_dir().join(format!("novelty_v19_{}.db", std::process::id()));
        let _ = std::fs::remove_file(&dir);
        let options = SqliteConnectOptions::new()
            .filename(&dir)
            .create_if_missing(true);
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        sqlx::raw_sql(
            r"
CREATE TABLE novels (
  source TEXT NOT NULL, work_id TEXT NOT NULL, title TEXT, writer TEXT, story TEXT,
  general_firstup INTEGER, general_lastup INTEGER, novel_updated_at TEXT, cached_at INTEGER,
  is_private INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (source, work_id)
);
CREATE TABLE library_entries (source TEXT NOT NULL, work_id TEXT NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (source, work_id));
CREATE TABLE reading_history (source TEXT NOT NULL, work_id TEXT NOT NULL, last_episode_id INTEGER, viewed_at INTEGER NOT NULL, updated_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (source, work_id));
CREATE TABLE episode_list_entries (source TEXT NOT NULL, work_id TEXT NOT NULL, episode_id INTEGER NOT NULL, subtitle TEXT, url TEXT, published_at TEXT, revised_at TEXT, fetched_at INTEGER, PRIMARY KEY (source, work_id, episode_id));
CREATE TABLE episode_contents (source TEXT NOT NULL, work_id TEXT NOT NULL, episode_id INTEGER NOT NULL, content TEXT, fetched_at INTEGER, revised_at TEXT, PRIMARY KEY (source, work_id, episode_id));
INSERT INTO novels(source, work_id, title, writer, general_firstup, general_lastup, cached_at)
  VALUES ('narou', 'n1', 'タイトル', '作者', 1362260307000, 1362260307000, 1);
INSERT INTO library_entries VALUES ('narou', 'n1', 10);
INSERT INTO reading_history VALUES ('narou', 'n1', 2, 20, 20);
INSERT INTO episode_contents VALUES ('narou', 'n1', 1, '[]', 1, NULL);
PRAGMA user_version = 19;
",
        )
        .execute(&pool)
        .await
        .unwrap();
        migrate_and_ensure(&pool, &dir).await.unwrap();
        assert_eq!(user_version(&pool).await.unwrap(), 20);
        let columns =
            sqlx::query_scalar::<_, String>("SELECT name FROM pragma_table_info('novels')")
                .fetch_all(&pool)
                .await
                .unwrap_or_default();
        assert!(!columns.iter().any(|c| c == "general_firstup"));
        let title: String = sqlx::query_scalar("SELECT title FROM novels WHERE work_id = 'n1'")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(title, "タイトル");
        pool.close().await;
        let _ = std::fs::remove_file(&dir);
    }
}
