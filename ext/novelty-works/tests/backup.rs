//! What is kept, on a disk: opened, taken over from the app before, copied and put back.

use std::path::{Path, PathBuf};

use novelty_works::db::{self, backup, queries};
use nsh_core::element::{AppDirs, EngineContext};
use serde_json::Value;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};

async fn add(work_id: &str) {
    let novel = format!(r#"{{"source":"narou","workId":"{work_id}","title":"作"}}"#);
    queries::upsert_novel(&novel).await.unwrap();
    queries::add_library("narou", work_id).await.unwrap();
}

async fn library() -> Vec<String> {
    let all: Value = serde_json::from_str(&queries::library().await.unwrap()).unwrap();
    let ids = all.as_array().unwrap().iter();
    let mut ids: Vec<_> = ids
        .map(|it| it["workId"].as_str().unwrap().into())
        .collect();
    ids.sort();
    ids
}

/// Another app's database, or one of ours that something is wrong with.
async fn database(path: &Path, sql: &'static str) {
    let _ = std::fs::remove_file(path);
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true);
    let pool = SqlitePoolOptions::new().connect_with(options).await;
    let pool = pool.unwrap();
    sqlx::raw_sql(sql).execute(&pool).await.unwrap();
    pool.close().await;
}

/// The directory of the app, and of its files in it as Android has them.
fn directories() -> (PathBuf, AppDirs) {
    let app = std::env::temp_dir().join(format!("novelty_backup_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&app);
    std::fs::create_dir_all(app.join("app_flutter")).unwrap();
    let mut dirs = AppDirs::default();
    dirs.data_dir = Some(app.join("files/nsh/novelty"));
    (app, dirs)
}

#[tokio::test]
async fn a_copy_takes_the_place_of_what_is_kept_and_nothing_else_does() {
    let (app, dirs) = directories();
    let context = EngineContext::default().with(dirs);
    let _entered = context.enter();
    let kept = db::db_path().unwrap();
    let pending = backup::pending_import_path().unwrap();

    // A first start. What it has is then the app's before this one, which is taken over.
    db::open_default().await.unwrap();
    add("n1").await;
    let before = app.join("app_flutter/novelty.db");
    backup::vacuum_into(&before).await.unwrap();
    std::fs::remove_file(&kept).unwrap();
    db::open_default().await.unwrap();
    assert_eq!(library().await, ["n1"]);

    let copy = app.join("it's a copy.db");
    backup::vacuum_into(&copy).await.unwrap();
    add("n2").await;
    db::open_default().await.unwrap(); // The next start.
    assert_eq!(library().await, ["n1", "n2"]);

    // What is no copy is told from one, and leaves all as it is.
    let wrong = app.join("wrong.db");
    let broken = "ファイルが壊れているため復元できません。";
    assert_eq!(backup::stage_import(&wrong).await.unwrap_err(), broken);
    std::fs::write(&wrong, "SQLite format 3\0").unwrap();
    assert_eq!(backup::stage_import(&wrong).await.unwrap_err(), broken);
    std::fs::write(&wrong, "本文".repeat(100)).unwrap();
    let error = backup::stage_import(&wrong).await.unwrap_err();
    assert_eq!(error, "Noveltyのバックアップファイルではありません。");
    database(&wrong, "CREATE TABLE songs (id INTEGER)").await;
    let error = backup::stage_import(&wrong).await.unwrap_err();
    assert_eq!(error, "Noveltyのバックアップファイルではありません。");
    database(&wrong, "CREATE TABLE novels (id); PRAGMA user_version = 21").await;
    let error = backup::stage_import(&wrong).await.unwrap_err();
    assert!(error.contains("新しいバージョン"), "{error}");
    // Half of it, as from a download that was cut short.
    let mut half = std::fs::read(&copy).unwrap();
    half.truncate(half.len() / 2);
    std::fs::write(&wrong, half).unwrap();
    assert_eq!(backup::stage_import(&wrong).await.unwrap_err(), broken);
    assert!(!pending.exists());
    assert_eq!(library().await, ["n1", "n2"]);

    // One that looks like ours and cannot be brought up to date: what was kept is there again.
    database(
        &wrong,
        "CREATE TABLE novels (ncode TEXT); CREATE TABLE library_entries_v17 (one);
         CREATE TABLE library_entries (ncode TEXT); PRAGMA user_version = 16",
    )
    .await;
    let staged = backup::stage_import(&wrong).await.unwrap();
    assert!(backup::apply_import(&staged).await.is_err());
    assert_eq!(library().await, ["n1", "n2"]);
    assert!(backup::apply_import(&staged).await.is_err()); // It is used up.
    assert_eq!(library().await, ["n1", "n2"]);

    // Nor does one that cannot be put in place: a directory is none to take the place of a file.
    assert!(backup::apply_import(&app).await.is_err());
    assert_eq!(library().await, ["n1", "n2"]);

    let staged = backup::stage_import(&copy).await.unwrap();
    assert_eq!(staged, pending);
    backup::apply_import(&staged).await.unwrap();
    assert_eq!(library().await, ["n1"]);
    assert!(copy.exists() && !pending.exists());
    add("n3").await; // It is written to as any other.
    db::open_default().await.unwrap();
    assert_eq!(library().await, ["n1", "n3"]);
    std::fs::remove_dir_all(&app).unwrap();
}
