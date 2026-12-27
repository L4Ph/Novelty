//! Database backup export/import and validation.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::json;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};

use crate::{
    CURRENT_SCHEMA_VERSION, close_pool, db_path, get_pool, open_default, table_exists, user_version,
};

#[must_use]
pub fn pending_import_path() -> Option<PathBuf> {
    db_path()
        .ok()
        .map(|p| p.with_file_name("novelty.db.import_pending"))
}

#[allow(clippy::many_single_char_names)]
fn backup_file_name() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_secs()).unwrap_or(i64::MAX));
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    let (h, mi, s) = (rem / 3600, (rem % 3600) / 60, rem % 60);
    format!("novelty_backup_{y:04}{m:02}{d:02}_{h:02}{mi:02}{s:02}_v{CURRENT_SCHEMA_VERSION}.db")
}

#[allow(clippy::many_single_char_names)]
const fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// Checks that `path` is a readable Novelty backup this app can migrate.
/// # Errors
/// Returns an error message when the operation fails.
pub async fn validate_backup(path: &Path) -> Result<(), String> {
    let meta = std::fs::metadata(path).map_err(|_| "ファイルが空か壊れています".to_owned())?;
    if meta.len() < 100 {
        return Err("ファイルが空か壊れています".to_owned());
    }
    let mut magic = [0_u8; 16];
    {
        let mut file =
            std::fs::File::open(path).map_err(|e| format!("データベースを開けません: {e}"))?;
        file.read_exact(&mut magic)
            .map_err(|_| "ファイルが空か壊れています".to_owned())?;
    }
    if &magic != b"SQLite format 3\0" {
        return Err("SQLiteのデータベースではありません".to_owned());
    }
    let options = SqliteConnectOptions::new()
        .filename(path)
        .read_only(true)
        .create_if_missing(false);
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .map_err(|e| format!("データベースを開けません: {e}"))?;
    let result = async {
        let version = user_version(&pool)
            .await
            .map_err(|e| format!("データベースを開けません: {e}"))?;
        if version > CURRENT_SCHEMA_VERSION {
            return Err(format!(
                "このバックアップは新しいバージョンのアプリで作成されています（v{version}、現在は v{CURRENT_SCHEMA_VERSION}）"
            ));
        }
        if !table_exists(&pool, "novels").await {
            return Err("このアプリのバックアップではありません".to_owned());
        }
        let check = sqlx::query_scalar::<_, String>("PRAGMA quick_check")
            .fetch_one(&pool)
            .await
            .map_err(|e| format!("データベースを開けません: {e}"))?;
        if check != "ok" {
            return Err("データベースが壊れています".to_owned());
        }
        Ok(())
    }
    .await;
    pool.close().await;
    result
}

/// Copies the database consistently into `dest` with `VACUUM INTO`.
/// # Errors
/// Returns an error message when the operation fails.
pub async fn vacuum_into(dest: &Path) -> Result<(), String> {
    let escaped = dest.to_string_lossy().replace('\'', "''");
    let pool = get_pool()?;
    // The destination path is escaped by doubling single quotes (SQLite string literal).
    sqlx::raw_sql(sqlx::AssertSqlSafe(format!("VACUUM INTO '{escaped}'")))
        .execute(&pool)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn export_via_picker(suggested_name: Option<&str>) -> Result<Option<String>, String> {
    let dir = nsh_core::cache_dir().ok_or_else(|| "cache directory unavailable".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = suggested_name
        .filter(|n| !n.is_empty())
        .map_or_else(backup_file_name, str::to_owned);
    let temp = dir.join(&name);
    let _ = std::fs::remove_file(&temp);
    vacuum_into(&temp).await?;
    let result = novelty_platform::save_file(&temp, &name).await;
    let _ = std::fs::remove_file(&temp);
    result
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn export_direct_via_picker(
    suggested_name: Option<&str>,
) -> Result<Option<String>, String> {
    let db_file = db_path()?;
    if !db_file.exists() {
        return Err("データベースファイルが見つかりません".to_owned());
    }
    let dir = nsh_core::cache_dir().ok_or_else(|| "cache directory unavailable".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = suggested_name
        .filter(|n| !n.is_empty())
        .map_or_else(backup_file_name, str::to_owned);
    let temp = dir.join(&name);
    std::fs::copy(&db_file, &temp).map_err(|e| e.to_string())?;
    let result = novelty_platform::save_file(&temp, &name).await;
    let _ = std::fs::remove_file(&temp);
    result
}

/// Validates `picked` and stages it as `novelty.db.import_pending`.
/// # Errors
/// Returns an error message when the operation fails.
pub async fn stage_import(picked: &Path) -> Result<PathBuf, String> {
    validate_backup(picked).await?;
    let pending = pending_import_path().ok_or_else(|| "data directory unavailable".to_owned())?;
    if pending.exists() {
        let _ = std::fs::remove_file(&pending);
    }
    std::fs::copy(picked, &pending).map_err(|e| e.to_string())?;
    Ok(pending)
}

/// # Errors
/// Returns an error message when the operation fails.
pub async fn pick_and_stage_import() -> Result<String, String> {
    let dir = nsh_core::cache_dir().ok_or_else(|| "cache directory unavailable".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let picked = novelty_platform::pick_file(&dir).await?;
    let Some(picked) = picked else {
        return Ok(json!({"cancelled": true}).to_string());
    };
    let staged = stage_import(Path::new(&picked)).await;
    let _ = std::fs::remove_file(&picked);
    match staged {
        Ok(pending) => Ok(json!({
            "cancelled": false,
            "pendingPath": pending.to_string_lossy(),
        })
        .to_string()),
        Err(e) => Err(e),
    }
}

/// Swaps the staged database in, keeping the previous one as `.bak`.
/// # Errors
/// Returns an error message when the operation fails.
pub async fn apply_import(pending: &Path) -> Result<(), String> {
    if !pending.exists() {
        return Err(format!(
            "ステージング済みファイルが見つかりません: {}",
            pending.display()
        ));
    }
    let db_file = db_path()?;
    let backup = db_file.with_extension("db.bak");
    if db_file.exists() {
        std::fs::copy(&db_file, &backup).map_err(|e| e.to_string())?;
    }
    close_pool().await;
    for suffix in ["-journal", "-wal", "-shm"] {
        let sidecar = PathBuf::from(format!("{}{suffix}", db_file.display()));
        if sidecar.exists() {
            let _ = std::fs::remove_file(sidecar);
        }
    }
    if std::fs::rename(pending, &db_file).is_err() {
        if backup.exists() {
            let _ = std::fs::copy(&backup, &db_file);
        }
        let _ = std::fs::remove_file(pending);
        return Err("データベースの置き換えに失敗しました".to_owned());
    }
    match open_default().await {
        Ok(()) => Ok(()),
        Err(e) => {
            if backup.exists() {
                let _ = std::fs::copy(&backup, &db_file);
            }
            let _ = open_default().await;
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn backup_file_name_format() {
        let name = backup_file_name();
        assert!(name.starts_with("novelty_backup_"));
        assert!(name.ends_with("_v20.db"));
    }
}
