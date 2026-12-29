//! Database backup export/import and validation.

use std::io::Read;
use std::path::{Path, PathBuf};

use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};

use super::{
    CURRENT_SCHEMA_VERSION, close_pool, db_path, get_pool, open_default, table_exists, user_version,
};

#[must_use]
pub fn pending_import_path() -> Option<PathBuf> {
    db_path()
        .ok()
        .map(|p| p.with_file_name("novelty.db.import_pending"))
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

/// Lets the user save a copy: where it is, or nothing when they did not. One that would not open is
/// copied as it is.
/// # Errors
/// When there is nothing to copy, or it cannot be written.
pub async fn export(name: &str) -> Result<Option<String>, String> {
    let dir = nsh_core::cache_dir().ok_or_else(|| "cache directory unavailable".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let temp = dir.join(name);
    let _ = std::fs::remove_file(&temp);
    if get_pool().is_ok() {
        vacuum_into(&temp).await?;
    } else {
        let db_file = db_path()?;
        if !db_file.exists() {
            return Err("データベースファイルが見つかりません".to_owned());
        }
        std::fs::copy(&db_file, &temp).map_err(|e| e.to_string())?;
    }
    let result = super::files::save_file(&temp, name).await;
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

/// Lets the user pick a copy, and puts it in the place of what is open; false when they picked none.
/// # Errors
/// When it is no database of this app's, or cannot be put in place.
pub async fn restore() -> Result<bool, String> {
    let dir = nsh_core::cache_dir().ok_or_else(|| "cache directory unavailable".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let Some(picked) = super::files::pick_file(&dir).await? else {
        return Ok(false);
    };
    let staged = stage_import(Path::new(&picked)).await;
    let _ = std::fs::remove_file(&picked);
    apply_import(&staged?).await?;
    Ok(true)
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
