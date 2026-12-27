//! Novelty's Rust side: vertical typesetting, site parsers and SQLite storage.

mod content;
mod db;
mod layout;
mod parser;
mod sites;

use nsh_core::prelude::*;
use serde_json::Value;

use crate::content::{from_hybrid, to_hybrid, to_markup};

/// Vertical and horizontal typesetting for the reader.
#[module]
pub struct Typesetter;

#[module]
impl Typesetter {
    /// Lays `text` out and returns `{ width, height, pages: [[{ ch, kind, x, y, size }]] }`.
    #[must_use]
    #[allow(clippy::too_many_arguments, clippy::needless_pass_by_value)]
    pub fn layout(
        text: String,
        em: f32,
        line_height: f32,
        width: f32,
        height: f32,
        vertical: bool,
        ruby_enabled: bool,
    ) -> String {
        layout::layout(
            &text,
            em,
            line_height,
            width,
            height,
            vertical,
            ruby_enabled,
        )
        .to_string()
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
        to_hybrid(&parser::parse_narou_content(&html))
    }

    /// Parses a kakuyomu episode body HTML into Hybrid JSON.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_body(html: String) -> String {
        to_hybrid(&parser::parse_kakuyomu_content(&html))
    }

    /// Converts stored Hybrid JSON into the markup used by the typesetter.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn content_markup(hybrid: String, ruby_enabled: bool) -> String {
        match from_hybrid(&hybrid) {
            Ok(elements) => to_markup(&elements, ruby_enabled),
            Err(_) => String::new(),
        }
    }

    /// Parses a narou table-of-contents page into episodes JSON.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn narou_toc(html: String) -> String {
        sites::narou_parse_episodes(&html).to_string()
    }

    /// Parses a narou episode page into `{ title, index, bodyHtml }`.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn narou_episode(html: String, is_short: bool) -> String {
        sites::narou_parse_episode(&html, is_short).to_string()
    }

    /// Parses a narou API JSON response into `{ allCount, novels }`.
    #[allow(clippy::needless_pass_by_value)]
    pub fn narou_api(json: String) -> Result<String, String> {
        sites::narou_parse_api(&json).map(|v| v.to_string())
    }

    /// Parses a kakuyomu work page into a novel JSON.
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_work(html: String, work_id: String) -> Result<String, String> {
        sites::kakuyomu_parse_work(&html, &work_id).map(|v| v.to_string())
    }

    /// Finds the first episode id in a kakuyomu work page.
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_first_episode(html: String, work_id: String) -> Result<String, String> {
        sites::kakuyomu_parse_first_episode(&html, &work_id)
    }

    /// Parses a kakuyomu episode sidebar page into episodes JSON.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_toc(html: String) -> String {
        sites::kakuyomu_parse_toc(&html).to_string()
    }

    /// Parses a kakuyomu episode page into `{ title, bodyHtml }`.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_episode(html: String) -> String {
        sites::kakuyomu_parse_episode(&html).to_string()
    }

    /// Parses a kakuyomu search page into `{ allCount, novels }`.
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_search(html: String) -> Result<String, String> {
        sites::kakuyomu_parse_search(&html).map(|v| v.to_string())
    }

    /// Parses a kakuyomu ranking page into `{ hasNextPage, novels }`.
    #[allow(clippy::needless_pass_by_value)]
    pub fn kakuyomu_ranking(html: String) -> Result<String, String> {
        sites::kakuyomu_parse_ranking(&html).map(|v| v.to_string())
    }
}

/// SQLite persistence (schema v20).
#[module]
pub struct Db;

#[module]
impl Db {
    /// Library novels joined with reading progress.
    #[allow(clippy::needless_pass_by_value)]
    pub fn library() -> Result<String, String> {
        db::library()
    }

    /// Reading history ordered by last viewed.
    #[allow(clippy::needless_pass_by_value)]
    pub fn history() -> Result<String, String> {
        db::history()
    }

    /// One novel with its TOC and library flag.
    #[allow(clippy::needless_pass_by_value)]
    pub fn novel(source: String, work_id: String) -> Result<String, String> {
        db::novel(&source, &work_id)
    }

    /// Inserts or updates a novel row.
    #[allow(clippy::needless_pass_by_value)]
    pub fn upsert_novel(novel: String) -> Result<(), String> {
        db::upsert_novel(&novel)
    }

    /// Replaces the stored TOC for a novel.
    #[allow(clippy::needless_pass_by_value)]
    pub fn set_toc(source: String, work_id: String, episodes: String) -> Result<(), String> {
        db::set_toc(&source, &work_id, &episodes)
    }

    /// Saves an episode body (Hybrid JSON).
    #[allow(clippy::needless_pass_by_value)]
    pub fn save_episode(
        source: String,
        work_id: String,
        episode_id: i64,
        content: String,
        revised: Option<String>,
    ) -> Result<(), String> {
        db::save_episode(&source, &work_id, episode_id, &content, revised.as_deref())
    }

    /// Reads a cached episode (`{ content, subtitle, url }`).
    #[allow(clippy::needless_pass_by_value)]
    pub fn get_episode(source: String, work_id: String, episode_id: i64) -> Result<String, String> {
        db::get_episode(&source, &work_id, episode_id)
    }

    /// Adds a novel to the library.
    #[allow(clippy::needless_pass_by_value)]
    pub fn add_library(source: String, work_id: String) -> Result<(), String> {
        db::add_library(&source, &work_id)
    }

    /// Removes a novel from the library.
    #[allow(clippy::needless_pass_by_value)]
    pub fn remove_library(source: String, work_id: String) -> Result<(), String> {
        db::remove_library(&source, &work_id)
    }

    /// Records that an episode was read.
    #[allow(clippy::needless_pass_by_value)]
    pub fn add_history(source: String, work_id: String, episode_id: i64) -> Result<(), String> {
        db::add_history(&source, &work_id, episode_id)
    }

    /// Removes a history entry.
    #[allow(clippy::needless_pass_by_value)]
    pub fn delete_history(source: String, work_id: String) -> Result<(), String> {
        db::delete_history(&source, &work_id)
    }

    /// Deletes a novel and all its data.
    #[allow(clippy::needless_pass_by_value)]
    pub fn delete_novel(source: String, work_id: String) -> Result<(), String> {
        db::delete_novel(&source, &work_id)
    }

    /// Deletes downloaded episode bodies for a novel.
    #[allow(clippy::needless_pass_by_value)]
    pub fn delete_downloaded(source: String, work_id: String) -> Result<(), String> {
        db::delete_downloaded(&source, &work_id)
    }

    /// Deletes one cached episode body.
    #[allow(clippy::needless_pass_by_value)]
    pub fn delete_episode_content(
        source: String,
        work_id: String,
        episode_id: i64,
    ) -> Result<(), String> {
        db::delete_episode_content(&source, &work_id, episode_id)
    }

    /// Database counts and content size.
    #[allow(clippy::needless_pass_by_value)]
    pub fn stats() -> Result<String, String> {
        db::stats()
    }

    /// Reads a preference value.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn pref_get(key: String) -> Option<String> {
        db::pref_get(&key)
    }

    /// Writes a preference value.
    #[allow(clippy::needless_pass_by_value)]
    pub fn pref_set(key: String, value: String) -> Result<(), String> {
        db::pref_set(&key, &value)
    }
}

#[native_module("novelty-native")]
fn native(registry: &mut Registry) {
    registry.module::<Typesetter>();
    registry.module::<Parsers>();
    registry.module::<Db>();
}

// Keep the JSON helper referenced for tests/tools.
#[allow(dead_code)]
fn _assert_value(_: Value) {}
