//! SQLite persistence (schema v20, compatible with the Flutter Drift database).
//!
//! Queries are typed at compile time by Reylo (`reylo::sql` modules) against the
//! schema in `reylo/schema.sql` and executed on sqlx's SQLite driver.

#![allow(clippy::derive_partial_eq_without_eq)]

pub mod backup;
mod files;
pub mod migrations;
pub mod queries;

use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};
use sqlx::sqlite::{SqliteConnectOptions, SqliteExecutor, SqlitePool, SqlitePoolOptions};

pub const CURRENT_SCHEMA_VERSION: i64 = 20;

pub(crate) const SCHEMA: &str = include_str!("../../reylo/schema.sql");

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
    // What was being written as the app ended is undone by its journal, once that is beside it.
    for suffix in ["-journal", "-wal"] {
        let beside = |path: &Path| PathBuf::from(format!("{}{suffix}", path.display()));
        if beside(&old).exists() {
            std::fs::copy(beside(&old), beside(path)).map_err(|e| e.to_string())?;
        }
    }
    let part = path.with_extension("part");
    std::fs::copy(old, &part)
        .and_then(|_| std::fs::rename(&part, path))
        .map_err(|e| e.to_string())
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

pub(crate) async fn table_exists(at: impl SqliteExecutor<'_>, name: &str) -> bool {
    sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name = ?",
    )
    .bind(name)
    .fetch_one(at)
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
    if !path.exists()
        && let Some(app) = app_dir()
    {
        copy_flutter_database(&app, &path)?;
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

    let old = {
        let mut slot = pool_slot().lock().map_err(|e| e.to_string())?;
        slot.replace(pool)
    };
    if let Some(old) = old {
        old.close().await;
    }
    Ok(())
}

/// Opens an empty database in memory, for tests of what is built on this one.
/// # Errors
/// Returns an error message when the operation fails.
#[doc(hidden)]
pub async fn open_in_memory() -> Result<(), String> {
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect("sqlite::memory:")
        .await
        .map_err(|e| e.to_string())?;
    sqlx::raw_sql(SCHEMA)
        .execute(&pool)
        .await
        .map_err(|e| e.to_string())?;
    pool_slot().lock().map_err(|e| e.to_string())?.replace(pool);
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
    use super::queries;
    use super::*;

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

    /// A database of an earlier app, in memory.
    async fn earlier(version: i64, tables: &str) -> SqlitePool {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::raw_sql(sqlx::AssertSqlSafe(tables.to_owned()))
            .execute(&pool)
            .await
            .unwrap();
        set_user_version(&pool, version).await.unwrap();
        pool
    }

    /// What the user has of one work, whatever its tables: in the library, where they stopped, the
    /// text and the contents.
    async fn had(pool: &SqlitePool) -> String {
        sqlx::query_scalar(
            "SELECT json_array(n.title, n.is_private, l.added_at, h.last_episode_id, h.viewed_at,
               c.content, c.revised_at, e.revised_at)
             FROM novels n JOIN library_entries l USING (source, work_id)
             JOIN reading_history h USING (source, work_id)
             JOIN episode_contents c USING (source, work_id)
             JOIN episode_list_entries e USING (source, work_id, episode_id)
             WHERE source = 'narou' AND work_id = 'n1' AND episode_id = 2",
        )
        .fetch_one(pool)
        .await
        .unwrap()
    }

    const HAD: &str = r#"["作",0,10,2,20,"{\"rb\":[{\"base\":\"漢字\",\"off\":0,\"ruby\":\"かんじ\",\"type\":\"ruby\"}],\"txt\":\"漢字の\"}","2026","2026"]"#;
    const TEXT: &str = r#"[{"runtimeType":"rubyText","base":"漢字","ruby":"かんじ"},{"runtimeType":"plainText","text":"の"}]"#;

    /// Those of a version between 12 and 16, but for where the texts are.
    const NOVELS: &str = "
CREATE TABLE library_entries (ncode TEXT NOT NULL PRIMARY KEY, added_at INTEGER NOT NULL);
INSERT INTO library_entries VALUES ('n1', 10);
CREATE TABLE reading_history (ncode TEXT NOT NULL PRIMARY KEY, last_episode_id INTEGER,
  viewed_at INTEGER NOT NULL, updated_at INTEGER NOT NULL DEFAULT 0);
INSERT INTO reading_history VALUES ('n1', 2, 20, 20);
CREATE TABLE novels (ncode TEXT NOT NULL PRIMARY KEY, title TEXT, writer TEXT, story TEXT,
  novel_type INTEGER, \"end\" INTEGER, genre INTEGER, isr15 INTEGER, isbl INTEGER, isgl INTEGER,
  iszankoku INTEGER, istensei INTEGER, istenni INTEGER, keyword TEXT, general_firstup INTEGER,
  general_lastup INTEGER, global_point INTEGER, fav INTEGER, review_count INTEGER,
  rate_count INTEGER, all_point INTEGER, point_count INTEGER, daily_point INTEGER,
  weekly_point INTEGER, monthly_point INTEGER, quarter_point INTEGER, yearly_point INTEGER,
  general_all_no INTEGER, novel_updated_at TEXT, cached_at INTEGER);
INSERT INTO novels (ncode, title) VALUES ('n1', '作');";

    #[tokio::test]
    async fn what_the_user_had_in_an_earlier_app_is_there() {
        let path = Path::new("novelty.db");
        let first = format!(
            "CREATE TABLE library_novels (ncode TEXT PRIMARY KEY, title TEXT, writer TEXT, story TEXT,
               novel_type INTEGER, \"end\" INTEGER, general_all_no INTEGER, novel_updated_at TEXT,
               added_at INTEGER);
             INSERT INTO library_novels (ncode, title, added_at) VALUES ('n1', '作', 10);
             CREATE TABLE history (ncode TEXT PRIMARY KEY, last_episode INTEGER, viewed_at INTEGER,
               updated_at INTEGER);
             INSERT INTO history VALUES ('n1', 2, 20, 20);
             CREATE TABLE cached_episodes (ncode TEXT, episode INTEGER, content TEXT,
               cached_at INTEGER, revised TEXT);
             INSERT INTO cached_episodes VALUES ('n1', 2, '{TEXT}', 1, '2026');"
        );
        let whole = format!(
            "{NOVELS}
             CREATE TABLE episodes (ncode TEXT NOT NULL, episode_id INTEGER NOT NULL, subtitle TEXT,
               url TEXT, published_at TEXT, revised_at TEXT, content TEXT, fetched_at INTEGER,
               PRIMARY KEY (ncode, episode_id));
             INSERT INTO episodes VALUES ('n1', 2, '話', NULL, NULL, '2026', '{TEXT}', 1);"
        );
        let parted = format!(
            "{NOVELS}
             CREATE TABLE episode_list_entries (ncode TEXT NOT NULL, episode_id INTEGER NOT NULL,
               subtitle TEXT, url TEXT, published_at TEXT, revised_at TEXT, fetched_at INTEGER,
               PRIMARY KEY (ncode, episode_id));
             INSERT INTO episode_list_entries VALUES ('n1', 2, '話', NULL, NULL, '2026', 1);
             CREATE TABLE episode_contents (ncode TEXT NOT NULL, episode_id INTEGER NOT NULL,
               content TEXT, fetched_at INTEGER, revised_at TEXT, PRIMARY KEY (ncode, episode_id));
             INSERT INTO episode_contents VALUES ('n1', 2, '{TEXT}', 1, '2026');"
        );
        for (version, tables) in [(11, &first), (12, &whole), (15, &whole), (16, &parted)] {
            let pool = earlier(version, tables).await;
            migrate_and_ensure(&pool, path).await.unwrap();
            assert_eq!(had(&pool).await, HAD, "from {version}");
            assert_eq!(user_version(&pool).await.unwrap(), CURRENT_SCHEMA_VERSION);
            // Brought up to date, it is as any other: a second start finds nothing to do.
            migrate_and_ensure(&pool, path).await.unwrap();
            assert_eq!(had(&pool).await, HAD, "from {version}, again");
        }
    }

    #[tokio::test]
    async fn a_migration_that_fails_leaves_everything_as_it_was() {
        // Halfway through, a table is in the way.
        let tables = format!("{NOVELS} CREATE TABLE library_entries_v17 (one INTEGER);");
        let pool = earlier(16, &tables).await;
        let dump = || async {
            let all: Vec<String> = sqlx::query_scalar(
                "SELECT sql FROM sqlite_master WHERE sql NOT NULL ORDER BY name",
            )
            .fetch_all(&pool)
            .await
            .unwrap();
            all
        };
        let before = dump().await;
        assert!(migrations::migrate(&pool, 16).await.is_err());
        assert_eq!(dump().await, before);
        assert_eq!(user_version(&pool).await.unwrap(), 16);
        // With that out of the way it goes through.
        sqlx::raw_sql("DROP TABLE library_entries_v17")
            .execute(&pool)
            .await
            .unwrap();
        migrations::migrate(&pool, 16).await.unwrap();
        assert_eq!(user_version(&pool).await.unwrap(), CURRENT_SCHEMA_VERSION);
    }

    #[tokio::test]
    async fn the_flutter_app_s_database_comes_over_with_what_undoes_half_a_write() {
        let app = std::env::temp_dir().join(format!("novelty_flutter_{}", std::process::id()));
        let old = app.join("app_flutter");
        std::fs::create_dir_all(&old).unwrap();
        let new = app.join("novelty.db");
        copy_flutter_database(&app, &new).unwrap();
        assert!(!new.exists()); // Nothing to take over.

        std::fs::write(old.join("novelty.db"), "database").unwrap();
        std::fs::write(old.join("novelty.db-journal"), "journal").unwrap();
        copy_flutter_database(&app, &new).unwrap();
        let read = |name: &str| std::fs::read_to_string(app.join(name)).ok();
        assert_eq!(read("novelty.db").as_deref(), Some("database"));
        assert_eq!(read("novelty.db-journal").as_deref(), Some("journal"));
        assert_eq!((read("novelty.db-wal"), read("novelty.part")), (None, None));
        std::fs::remove_dir_all(&app).unwrap();
    }
}
