//! Platform file picking/saving for database backup export and import.

use std::path::Path;

#[cfg(target_os = "android")]
mod android;

#[cfg(target_os = "android")]
pub async fn pick_file(cache_dir: &Path) -> Result<Option<String>, String> {
    android::pick_file(cache_dir).await
}

#[cfg(target_os = "android")]
pub async fn save_file(source: &Path, suggested_name: &str) -> Result<Option<String>, String> {
    android::save_file(source, suggested_name).await
}

#[cfg(not(target_os = "android"))]
#[allow(clippy::unused_async)]
/// # Errors
/// Returns an error message when the operation fails.
pub async fn pick_file(_cache_dir: &Path) -> Result<Option<String>, String> {
    Err("このプラットフォームではアプリ内バックアップに対応していません".to_owned())
}

#[cfg(not(target_os = "android"))]
#[allow(clippy::unused_async)]
/// # Errors
/// Returns an error message when the operation fails.
pub async fn save_file(_source: &Path, _suggested_name: &str) -> Result<Option<String>, String> {
    Err("このプラットフォームではアプリ内バックアップに対応していません".to_owned())
}
