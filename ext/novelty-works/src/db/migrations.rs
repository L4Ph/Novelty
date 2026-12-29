//! Schema migrations from v12..v19 up to v20 (ported from the Flutter app).

use sqlx::sqlite::{SqliteConnection, SqlitePool};

use super::table_exists;
use crate::content;

const HYBRID_EMPTY: &str = "{\"txt\":\"\",\"rb\":[]}";

/// Brings the database to v20 all at once: one cut short, or that fails, is as it was before.
pub(super) async fn migrate(pool: &SqlitePool, from: i64) -> Result<(), (String, String)> {
    let conn = pool.acquire().await.map_err(|e| e.to_string());
    let mut conn = conn.map_err(|e| ("connect".to_owned(), e))?;
    let conn = &mut *conn;
    // Tables are put in each other's place. Inside a transaction this could not be set.
    let begin = "PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE";
    step("begin", raw(conn, begin)).await?;
    let mut done = steps(conn, from).await;
    if done.is_ok() {
        let commit = "PRAGMA user_version = 20; COMMIT";
        done = step("commit", raw(conn, commit)).await;
    }
    if done.is_err() {
        let _ = raw(conn, "ROLLBACK").await;
    } else if from < 19 {
        let _ = raw(conn, "VACUUM").await; // Smaller, and as good without.
    }
    let _ = raw(conn, "PRAGMA foreign_keys = ON").await;
    done
}

async fn steps(conn: &mut SqliteConnection, from: i64) -> Result<(), (String, String)> {
    if from < 12 {
        step("v12-legacy", migrate_legacy(conn)).await?;
    }
    if from < 16 {
        step("v16-episodes", migrate_to_v16(conn)).await?;
    }
    if from >= 12 {
        step("v16-columns", ensure_v16_columns(conn)).await?;
    }
    if from < 17 {
        step("v17-providers", migrate_to_v17(conn)).await?;
    }
    if from < 18 {
        step("v18-hybrid", migrate_to_v18(conn)).await?;
    }
    if from < 19 {
        step("v19-search", migrate_to_v19(conn)).await?;
    }
    step("v20-drop-columns", migrate_to_v20(conn)).await
}

async fn step(
    name: &str,
    result: impl std::future::Future<Output = Result<(), String>>,
) -> Result<(), (String, String)> {
    result.await.map_err(|e| (name.to_owned(), e))
}

async fn raw(conn: &mut SqliteConnection, sql: &str) -> Result<(), String> {
    // SQL here is assembled only from fixed migration statements and audited identifiers.
    sqlx::raw_sql(sqlx::AssertSqlSafe(sql.to_owned()))
        .execute(&mut *conn)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

async fn column_names(conn: &mut SqliteConnection, table: &str) -> Vec<String> {
    let sql = format!("PRAGMA table_info({table})");
    let rows = sqlx::query(sqlx::AssertSqlSafe(sql))
        .fetch_all(&mut *conn)
        .await
        .unwrap_or_default();
    rows.iter()
        .filter_map(|row| {
            use sqlx::Row;
            row.try_get::<String, _>("name").ok()
        })
        .collect()
}

async fn add_column_if_missing(
    conn: &mut SqliteConnection,
    table: &str,
    column: &str,
    ddl: &str,
) -> Result<(), String> {
    if !column_names(conn, table).await.iter().any(|c| c == column) {
        raw(
            conn,
            &format!("ALTER TABLE {table} ADD COLUMN {column} {ddl}"),
        )
        .await?;
    }
    Ok(())
}

async fn ensure_v16_columns(conn: &mut SqliteConnection) -> Result<(), String> {
    add_column_if_missing(conn, "novels", "is_private", "INTEGER NOT NULL DEFAULT 0").await?;
    add_column_if_missing(conn, "novels", "user_id", "INTEGER").await?;
    Ok(())
}

async fn migrate_legacy(conn: &mut SqliteConnection) -> Result<(), String> {
    raw(
        conn,
        r#"
CREATE TABLE IF NOT EXISTS novels (
  ncode TEXT NOT NULL PRIMARY KEY,
  title TEXT, writer TEXT, user_id INTEGER, story TEXT, novel_type INTEGER,
  "end" INTEGER, genre INTEGER, isr15 INTEGER, isbl INTEGER, isgl INTEGER,
  iszankoku INTEGER, istensei INTEGER, istenni INTEGER, keyword TEXT,
  general_firstup INTEGER, general_lastup INTEGER, global_point INTEGER,
  fav INTEGER, review_count INTEGER, rate_count INTEGER, all_point INTEGER,
  point_count INTEGER, daily_point INTEGER, weekly_point INTEGER,
  monthly_point INTEGER, quarter_point INTEGER, yearly_point INTEGER,
  general_all_no INTEGER, novel_updated_at TEXT, cached_at INTEGER,
  is_private INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS library_entries (
  ncode TEXT NOT NULL PRIMARY KEY, added_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reading_history (
  ncode TEXT NOT NULL PRIMARY KEY, last_episode_id INTEGER,
  viewed_at INTEGER NOT NULL, updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS episodes (
  ncode TEXT NOT NULL, episode_id INTEGER NOT NULL, subtitle TEXT, url TEXT,
  published_at TEXT, revised_at TEXT, content TEXT, fetched_at INTEGER,
  PRIMARY KEY (ncode, episode_id)
);
"#,
    )
    .await?;

    if table_exists(&mut *conn, "library_novels").await {
        raw(
            conn,
            r#"
INSERT OR IGNORE INTO novels (ncode, title, writer, story, novel_type, "end", general_all_no, novel_updated_at)
  SELECT ncode, title, writer, story, novel_type, "end", general_all_no, novel_updated_at FROM library_novels;
INSERT OR IGNORE INTO library_entries (ncode, added_at) SELECT ncode, added_at FROM library_novels;
"#,
        )
        .await?;
    }
    if table_exists(&mut *conn, "history").await {
        raw(
            conn,
            r"
INSERT OR IGNORE INTO novels (ncode, cached_at)
  SELECT ncode, viewed_at FROM history WHERE viewed_at IS NOT NULL;
UPDATE novels SET cached_at = (SELECT viewed_at FROM history WHERE history.ncode = novels.ncode)
  WHERE EXISTS (SELECT 1 FROM history WHERE history.ncode = novels.ncode);
INSERT OR IGNORE INTO reading_history (ncode, last_episode_id, viewed_at, updated_at)
  SELECT ncode, last_episode, viewed_at, updated_at FROM history;
",
        )
        .await?;
    }
    if table_exists(&mut *conn, "cached_episodes").await {
        raw(
            conn,
            r"
INSERT OR IGNORE INTO episodes (ncode, episode_id, content, fetched_at, revised_at)
  SELECT ncode, episode, content, cached_at, revised FROM cached_episodes;
",
        )
        .await?;
    }
    raw(
        conn,
        "DROP TABLE IF EXISTS library_novels; DROP TABLE IF EXISTS history; DROP TABLE IF EXISTS cached_episodes;",
    )
    .await
}

async fn migrate_to_v16(conn: &mut SqliteConnection) -> Result<(), String> {
    raw(
        conn,
        r"
CREATE TABLE IF NOT EXISTS episode_list_entries (
  ncode TEXT NOT NULL, episode_id INTEGER NOT NULL, subtitle TEXT, url TEXT,
  published_at TEXT, revised_at TEXT, fetched_at INTEGER,
  PRIMARY KEY (ncode, episode_id)
);
CREATE TABLE IF NOT EXISTS episode_contents (
  ncode TEXT NOT NULL, episode_id INTEGER NOT NULL, content TEXT,
  fetched_at INTEGER, revised_at TEXT, PRIMARY KEY (ncode, episode_id)
);
",
    )
    .await?;
    if table_exists(&mut *conn, "episodes").await {
        raw(
            conn,
            r"
INSERT OR IGNORE INTO episode_list_entries (ncode, episode_id, subtitle, url, published_at, revised_at, fetched_at)
  SELECT ncode, episode_id, subtitle, url, published_at, revised_at, NULL FROM episodes;
UPDATE episode_list_entries SET
  subtitle = (SELECT subtitle FROM episodes e WHERE e.ncode = episode_list_entries.ncode AND e.episode_id = episode_list_entries.episode_id),
  url = (SELECT url FROM episodes e WHERE e.ncode = episode_list_entries.ncode AND e.episode_id = episode_list_entries.episode_id),
  published_at = (SELECT published_at FROM episodes e WHERE e.ncode = episode_list_entries.ncode AND e.episode_id = episode_list_entries.episode_id),
  revised_at = (SELECT revised_at FROM episodes e WHERE e.ncode = episode_list_entries.ncode AND e.episode_id = episode_list_entries.episode_id)
  WHERE EXISTS (SELECT 1 FROM episodes e WHERE e.ncode = episode_list_entries.ncode AND e.episode_id = episode_list_entries.episode_id);
INSERT OR IGNORE INTO episode_contents (ncode, episode_id, content, fetched_at, revised_at)
  SELECT ncode, episode_id, content, fetched_at, revised_at FROM episodes WHERE content IS NOT NULL;
UPDATE episode_contents SET
  content = (SELECT content FROM episodes e WHERE e.ncode = episode_contents.ncode AND e.episode_id = episode_contents.episode_id),
  fetched_at = (SELECT fetched_at FROM episodes e WHERE e.ncode = episode_contents.ncode AND e.episode_id = episode_contents.episode_id),
  revised_at = (SELECT revised_at FROM episodes e WHERE e.ncode = episode_contents.ncode AND e.episode_id = episode_contents.episode_id)
  WHERE EXISTS (SELECT 1 FROM episodes e WHERE e.ncode = episode_contents.ncode AND e.episode_id = episode_contents.episode_id);
DROP TABLE IF EXISTS episodes;
",
        )
        .await?;
    }
    Ok(())
}

async fn migrate_to_v17(conn: &mut SqliteConnection) -> Result<(), String> {
    raw(
        conn,
        r#"
CREATE TABLE novels_v17 (
  source TEXT NOT NULL, work_id TEXT NOT NULL, title TEXT, writer TEXT,
  user_id INTEGER, story TEXT, novel_type INTEGER, "end" INTEGER,
  genre_id TEXT, isr15 INTEGER, isbl INTEGER, isgl INTEGER, iszankoku INTEGER,
  istensei INTEGER, istenni INTEGER, keyword TEXT, general_firstup INTEGER,
  general_lastup INTEGER, global_point INTEGER, fav INTEGER, review_count INTEGER,
  rate_count INTEGER, all_point INTEGER, point_count INTEGER, daily_point INTEGER,
  weekly_point INTEGER, monthly_point INTEGER, quarter_point INTEGER,
  yearly_point INTEGER, general_all_no INTEGER, novel_updated_at TEXT,
  cached_at INTEGER, is_private INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, work_id)
);
INSERT INTO novels_v17 (
  source, work_id, title, writer, user_id, story, novel_type, "end", genre_id,
  isr15, isbl, isgl, iszankoku, istensei, istenni, keyword, general_firstup,
  general_lastup, global_point, fav, review_count, rate_count, all_point,
  point_count, daily_point, weekly_point, monthly_point, quarter_point,
  yearly_point, general_all_no, novel_updated_at, cached_at, is_private
)
SELECT 'narou', ncode, title, writer, user_id, story, novel_type, "end",
  CAST(genre AS TEXT), isr15, isbl, isgl, iszankoku, istensei, istenni, keyword,
  general_firstup, general_lastup, global_point, fav, review_count, rate_count,
  all_point, point_count, daily_point, weekly_point, monthly_point,
  quarter_point, yearly_point, general_all_no, novel_updated_at, cached_at,
  is_private
FROM novels;
DROP TABLE novels;
ALTER TABLE novels_v17 RENAME TO novels;
"#,
    )
    .await?;
    for (table, cols, select_cols) in [
        (
            "library_entries",
            "source, work_id, added_at",
            "SELECT 'narou', ncode, added_at FROM library_entries",
        ),
        (
            "reading_history",
            "source, work_id, last_episode_id, viewed_at, updated_at",
            "SELECT 'narou', ncode, last_episode_id, viewed_at, updated_at FROM reading_history",
        ),
        (
            "episode_list_entries",
            "source, work_id, episode_id, subtitle, url, published_at, revised_at, fetched_at",
            "SELECT 'narou', ncode, episode_id, subtitle, url, published_at, revised_at, fetched_at FROM episode_list_entries",
        ),
        (
            "episode_contents",
            "source, work_id, episode_id, content, fetched_at, revised_at",
            "SELECT 'narou', ncode, episode_id, content, fetched_at, revised_at FROM episode_contents",
        ),
    ] {
        if !table_exists(&mut *conn, table).await {
            continue;
        }
        let new_table = format!("{table}_v17");
        let cols_def = match table {
            "library_entries" => {
                "source TEXT NOT NULL, work_id TEXT NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (source, work_id)"
            }
            "reading_history" => {
                "source TEXT NOT NULL, work_id TEXT NOT NULL, last_episode_id INTEGER, viewed_at INTEGER NOT NULL, updated_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (source, work_id)"
            }
            "episode_list_entries" => {
                "source TEXT NOT NULL, work_id TEXT NOT NULL, episode_id INTEGER NOT NULL, subtitle TEXT, url TEXT, published_at TEXT, revised_at TEXT, fetched_at INTEGER, PRIMARY KEY (source, work_id, episode_id)"
            }
            _ => {
                "source TEXT NOT NULL, work_id TEXT NOT NULL, episode_id INTEGER NOT NULL, content TEXT, fetched_at INTEGER, revised_at TEXT, PRIMARY KEY (source, work_id, episode_id)"
            }
        };
        let sql = format!(
            "CREATE TABLE {new_table} ({cols_def});
             INSERT INTO {new_table} ({cols}) {select_cols};
             DROP TABLE {table};
             ALTER TABLE {new_table} RENAME TO {table};"
        );
        raw(conn, &sql).await?;
    }
    Ok(())
}

async fn migrate_to_v18(conn: &mut SqliteConnection) -> Result<(), String> {
    if table_exists(&mut *conn, "episode_contents").await {
        let rows: Vec<(String, String, i64, String)> = sqlx::query_as(
            "SELECT source, work_id, episode_id, content FROM episode_contents WHERE content IS NOT NULL",
        )
        .fetch_all(&mut *conn)
        .await
        .map_err(|e| e.to_string())?;
        for (source, work_id, episode_id, content) in rows {
            let trimmed = content.trim_start();
            let next = if content.is_empty() || content == "[]" || content == HYBRID_EMPTY {
                Some(HYBRID_EMPTY.to_owned())
            } else if trimmed.starts_with("{\"txt\"") || trimmed.starts_with("{\"rb\"") {
                None
            } else {
                content::from_hybrid(&content)
                    .ok()
                    .map(|elements| content::to_hybrid(&elements))
                    .filter(|hybrid| hybrid != &content)
            };
            if let Some(hybrid) = next
                && hybrid != content
            {
                sqlx::query(
                    "UPDATE episode_contents SET content = ? WHERE source = ? AND work_id = ? AND episode_id = ?",
                )
                .bind(hybrid)
                .bind(source)
                .bind(work_id)
                .bind(episode_id)
                .execute(&mut *conn)
                .await
                .map_err(|e| e.to_string())?;
            }
        }
    }
    raw(
        conn,
        "DROP TABLE IF EXISTS episodes_search;
         DROP TABLE IF EXISTS episodes_search_data;
         DROP TABLE IF EXISTS episodes_search_idx;
         DROP TABLE IF EXISTS episodes_search_content;
         DROP TABLE IF EXISTS episodes_search_docsize;
         DROP TABLE IF EXISTS episodes_search_config;",
    )
    .await
}

async fn migrate_to_v19(conn: &mut SqliteConnection) -> Result<(), String> {
    raw(
        conn,
        "DROP TABLE IF EXISTS novels_search;
         DROP TABLE IF EXISTS novels_search_data;
         DROP TABLE IF EXISTS novels_search_idx;
         DROP TABLE IF EXISTS novels_search_content;
         DROP TABLE IF EXISTS novels_search_docsize;
         DROP TABLE IF EXISTS novels_search_config;",
    )
    .await
}

async fn migrate_to_v20(conn: &mut SqliteConnection) -> Result<(), String> {
    let names = column_names(conn, "novels").await;
    for column in ["general_firstup", "general_lastup"] {
        if names.iter().any(|c| c == column) {
            raw(
                conn,
                &format!("ALTER TABLE novels DROP COLUMN \"{column}\""),
            )
            .await?;
        }
    }
    Ok(())
}
