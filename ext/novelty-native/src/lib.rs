//! Novelty's Rust nshm: what the crates under `crates/` do, as TSX calls it.

mod page;
mod shelf;

use nsh_core::prelude::*;

/// How much the database holds.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, JsObject)]
#[serde(rename_all = "camelCase", default)]
pub struct Stats {
    pub novels: f64,
    pub library: f64,
    pub history: f64,
    pub contents: f64,
    pub content_bytes: f64,
}

/// The file of the database, as a whole.
#[module]
pub struct Db;

#[module]
impl Db {
    /// Opens the database, migrating the legacy Flutter one.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn open() -> Result<(), String> {
        novelty_db::open_default().await?;
        shelf::at_hand().clear();
        Ok(())
    }

    /// The last migration failure report, if any.
    #[must_use]
    pub fn migration_error() -> Option<String> {
        novelty_db::migration_error()
    }

    /// Path of the persisted migration error report, if it exists.
    #[must_use]
    pub fn error_report_path() -> Option<String> {
        novelty_db::error_report_path_string()
    }

    /// Exports the open database as a backup file via the platform picker.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_export(suggested_name: Option<String>) -> Result<Option<String>, String> {
        novelty_db::backup::export_via_picker(suggested_name.as_deref()).await
    }

    /// Exports the raw database file (used by the recovery page).
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_export_direct(
        suggested_name: Option<String>,
    ) -> Result<Option<String>, String> {
        novelty_db::backup::export_direct_via_picker(suggested_name.as_deref()).await
    }

    /// Validates and stages a backup file; returns the pending path.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_import_pick() -> Result<String, String> {
        novelty_db::backup::pick_and_stage_import().await
    }

    /// Replaces the open database with the staged backup.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn backup_import_apply(pending_path: String) -> Result<(), String> {
        let applied = novelty_db::backup::apply_import(std::path::Path::new(&pending_path)).await;
        shelf::at_hand().clear();
        applied
    }

    /// Entry counts and stored content size.
    /// # Errors
    /// Returns an error message when the operation fails.
    pub async fn stats() -> Result<Stats, String> {
        let json = novelty_db::queries::stats().await?;
        serde_json::from_str(&json).map_err(|e| e.to_string())
    }
}

#[native_module("novelty-native")]
fn native(registry: &mut Registry) {
    registry.module::<shelf::Shelf>();
    registry.module::<Db>();
    registry.register::<page::EpisodeText>();
}
