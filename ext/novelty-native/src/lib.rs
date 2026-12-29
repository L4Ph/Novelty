//! Novelty's Rust nshm: exposes the crates under `crates/` to TSX.

use novelty_content::{from_hybrid, to_hybrid, to_markup};
use novelty_tategaki::layout::Setting;
use nsh_core::prelude::*;

/// Vertical and horizontal typesetting for the reader.
#[module]
pub struct Typesetter;

#[module]
impl Typesetter {
    /// How large Hybrid JSON content is once it is set: `{ contentWidth, contentHeight, pages }`.
    #[must_use]
    #[allow(clippy::too_many_arguments, clippy::needless_pass_by_value)]
    pub fn extent(
        hybrid: String,
        em: f32,
        line_height: f32,
        width: f32,
        height: f32,
        vertical: bool,
        ruby_enabled: bool,
        page_flip: bool,
    ) -> String {
        let setting = Setting {
            em,
            line_height,
            width,
            height,
            vertical,
            ruby_enabled,
            page_flip,
        };
        novelty_tategaki::layout::extent(&hybrid, &setting)
    }

    /// What there is to draw of it between `from` and `to`, or on the pages with these numbers:
    /// `[[op]]`, each op being `{ text, x, y, size, rotate?, scale?, boxWidth? }`.
    #[must_use]
    #[allow(clippy::too_many_arguments, clippy::needless_pass_by_value)]
    pub fn between(
        hybrid: String,
        em: f32,
        line_height: f32,
        width: f32,
        height: f32,
        vertical: bool,
        ruby_enabled: bool,
        page_flip: bool,
        from: f32,
        to: f32,
    ) -> String {
        let setting = Setting {
            em,
            line_height,
            width,
            height,
            vertical,
            ruby_enabled,
            page_flip,
        };
        novelty_tategaki::layout::between(&hybrid, &setting, from, to)
    }
}

/// Episode body parsing and Hybrid JSON content conversion.
#[module]
pub struct Parsers;

#[module]
impl Parsers {
    /// Parses a narou episode body HTML into Hybrid JSON.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn narou_body(html: String) -> String {
        to_hybrid(&novelty_parsers::parse_narou_content(&html))
    }

    /// Parses a kakuyomu episode body HTML into Hybrid JSON.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_body(html: String) -> String {
        to_hybrid(&novelty_parsers::parse_kakuyomu_content(&html))
    }

    /// Converts stored Hybrid JSON into the markup used by the typesetter.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn content_markup(hybrid: String, ruby_enabled: bool) -> String {
        from_hybrid(&hybrid).map_or_else(
            |_| String::new(),
            |elements| to_markup(&elements, ruby_enabled),
        )
    }

    /// Parses a narou table-of-contents page into episodes JSON.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn narou_toc(html: String) -> String {
        novelty_sites::narou_parse_episodes(&html).to_string()
    }

    /// Parses a narou episode page into `{ title, index, bodyHtml }`.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn narou_episode(html: String, is_short: bool) -> String {
        novelty_sites::narou_parse_episode(&html, is_short).to_string()
    }

    /// Parses a narou API JSON response into `{ allCount, novels }`.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub fn narou_api(json: String) -> Result<String, String> {
        novelty_sites::narou_parse_api(&json).map(|v| v.to_string())
    }

    /// Parses a kakuyomu work page into a novel JSON.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub fn kakuyomu_work(html: String, work_id: String) -> Result<String, String> {
        novelty_sites::kakuyomu_parse_work(&html, &work_id).map(|v| v.to_string())
    }

    /// Finds the first episode id in a kakuyomu work page.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub fn kakuyomu_first_episode(html: String, work_id: String) -> Result<String, String> {
        novelty_sites::kakuyomu_parse_first_episode(&html, &work_id)
    }

    /// Parses a kakuyomu episode sidebar page into episodes JSON.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_toc(html: String) -> String {
        novelty_sites::kakuyomu_parse_toc(&html).to_string()
    }

    /// Parses a kakuyomu episode page into `{ title, bodyHtml }`.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_episode(html: String) -> String {
        novelty_sites::kakuyomu_parse_episode(&html).to_string()
    }

    /// Parses a kakuyomu search page into `{ allCount, novels }`.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub fn kakuyomu_search(html: String) -> Result<String, String> {
        novelty_sites::kakuyomu_parse_search(&html).map(|v| v.to_string())
    }

    /// Parses a kakuyomu ranking page into `{ hasNextPage, novels }`.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub fn kakuyomu_ranking(html: String) -> Result<String, String> {
        novelty_sites::kakuyomu_parse_ranking(&html).map(|v| v.to_string())
    }
}

/// SQLite persistence (schema v20).
#[module]
pub struct Db;

#[module]
impl Db {
    /// Opens (or reopens) the database, running schema migrations (v12..v20).
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn open() -> Result<(), String> {
        novelty_db::open_default().await
    }

    /// The last migration error report as JSON, if opening failed.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn migration_error() -> Option<String> {
        novelty_db::migration_error()
    }

    /// Path of the saved migration error report.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn error_report_path() -> Option<String> {
        novelty_db::error_report_path_string()
    }

    /// The database file path, for the recovery screen.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn db_file_path() -> Option<String> {
        novelty_db::db_path()
            .ok()
            .map(|p| p.to_string_lossy().into_owned())
    }

    /// Retries opening the database after a migration failure.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn retry_open() -> Result<(), String> {
        novelty_db::retry_open().await
    }

    /// Exports the database through the system save picker; returns the saved name or null.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_export(suggested_name: Option<String>) -> Result<Option<String>, String> {
        novelty_db::backup::export_via_picker(suggested_name.as_deref()).await
    }

    /// Copies the raw database file through the save picker (recovery screen).
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_export_direct(
        suggested_name: Option<String>,
    ) -> Result<Option<String>, String> {
        novelty_db::backup::export_direct_via_picker(suggested_name.as_deref()).await
    }

    /// Picks a backup file, validates it and stages it for import.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_import_pick() -> Result<String, String> {
        novelty_db::backup::pick_and_stage_import().await
    }

    /// Swaps a staged backup in, migrating it on open.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_import_apply(pending_path: String) -> Result<(), String> {
        novelty_db::backup::apply_import(std::path::Path::new(&pending_path)).await
    }

    /// Library novels joined with reading progress.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn library() -> Result<String, String> {
        novelty_db::queries::library().await
    }

    /// Searches library novels by title, writer or story.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn library_search(query: String) -> Result<String, String> {
        novelty_db::queries::library_search(&query).await
    }

    /// Reading history ordered by last viewed.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn history() -> Result<String, String> {
        novelty_db::queries::history().await
    }

    /// One novel with its TOC and library flag.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn novel(source: String, work_id: String) -> Result<String, String> {
        novelty_db::queries::novel(&source, &work_id).await
    }

    /// Inserts or updates a novel row.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn upsert_novel(novel: String) -> Result<(), String> {
        novelty_db::queries::upsert_novel(&novel).await
    }

    /// Replaces the stored TOC for a novel.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn set_toc(source: String, work_id: String, episodes: String) -> Result<(), String> {
        novelty_db::queries::set_toc(&source, &work_id, &episodes).await
    }

    /// Saves an episode body (Hybrid JSON) and its metadata.
    #[allow(clippy::too_many_arguments, clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn save_episode(
        source: String,
        work_id: String,
        episode_id: i64,
        content: String,
        revised: Option<String>,
        subtitle: Option<String>,
        url: Option<String>,
        published_at: Option<String>,
    ) -> Result<(), String> {
        novelty_db::queries::save_episode(
            &source,
            &work_id,
            episode_id,
            &content,
            revised.as_deref(),
            subtitle.as_deref(),
            url.as_deref(),
            published_at.as_deref(),
        )
        .await
    }

    /// Reads a cached episode (`{ content, subtitle, url, revisedAt, fetchedAt }`).
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn get_episode(
        source: String,
        work_id: String,
        episode_id: i64,
    ) -> Result<String, String> {
        novelty_db::queries::get_episode(&source, &work_id, episode_id).await
    }

    /// Stored episode URL from the table of contents.
    #[allow(clippy::needless_pass_by_value)]
    pub async fn episode_url(source: String, work_id: String, episode_id: i64) -> Option<String> {
        novelty_db::queries::episode_url(&source, &work_id, episode_id).await
    }

    /// Adds a novel to the library.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn add_library(source: String, work_id: String) -> Result<(), String> {
        novelty_db::queries::add_library(&source, &work_id).await
    }

    /// Removes a novel from the library; optionally clears downloaded bodies.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn remove_library(
        source: String,
        work_id: String,
        delete_downloads: bool,
    ) -> Result<(), String> {
        novelty_db::queries::remove_library(&source, &work_id, delete_downloads).await
    }

    /// Records that an episode was read.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn add_history(
        source: String,
        work_id: String,
        episode_id: i64,
    ) -> Result<(), String> {
        novelty_db::queries::add_history(&source, &work_id, episode_id).await
    }

    /// Last read episode id for a novel.
    #[allow(clippy::needless_pass_by_value)]
    pub async fn last_read_episode(source: String, work_id: String) -> Option<i64> {
        novelty_db::queries::last_read_episode(&source, &work_id).await
    }

    /// Removes a history entry.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn delete_history(source: String, work_id: String) -> Result<(), String> {
        novelty_db::queries::delete_history(&source, &work_id).await
    }

    /// Deletes a novel and all its data.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn delete_novel(source: String, work_id: String) -> Result<(), String> {
        novelty_db::queries::delete_novel(&source, &work_id).await
    }

    /// Deletes downloaded episode bodies for a novel.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn delete_downloaded(source: String, work_id: String) -> Result<(), String> {
        novelty_db::queries::delete_downloaded(&source, &work_id).await
    }

    /// Deletes one cached episode body.
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn delete_episode_content(
        source: String,
        work_id: String,
        episode_id: i64,
    ) -> Result<(), String> {
        novelty_db::queries::delete_episode_content(&source, &work_id, episode_id).await
    }

    /// Marks a novel as private/deleted (placeholder row).
    #[allow(clippy::needless_pass_by_value)]
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn mark_private(source: String, work_id: String) -> Result<(), String> {
        novelty_db::queries::mark_private(&source, &work_id).await
    }

    /// Database counts and content size.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn stats() -> Result<String, String> {
        novelty_db::queries::stats().await
    }

    /// Download summaries: status 1 = downloading, 2 = completed.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn downloads(status: i64) -> Result<String, String> {
        novelty_db::queries::download_summaries(status).await
    }
}

#[native_module("novelty-native")]
fn native(registry: &mut Registry) {
    registry.module::<Typesetter>();
    registry.module::<Parsers>();
    registry.module::<Db>();
}
