//! What TSX gets, by the names it has there.

use nsh_core::prelude::*;
use serde::{Deserialize, Deserializer};
use serde_json::Value;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Default, Deserialize, PropEnum)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    #[default]
    Narou,
    Kakuyomu,
}

impl Source {
    /// As it is in the database.
    #[must_use]
    pub const fn id(self) -> &'static str {
        match self {
            Self::Narou => "narou",
            Self::Kakuyomu => "kakuyomu",
        }
    }
}

/// The database has 0 and 1, the sites have neither.
fn flag<'de, D: Deserializer<'de>>(from: D) -> Result<bool, D::Error> {
    Ok(match Value::deserialize(from)? {
        Value::Bool(yes) => yes,
        Value::Number(n) => n.as_i64() == Some(1),
        _ => false,
    })
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize, JsObject)]
#[serde(rename_all = "camelCase", default)]
pub struct Novel {
    pub source: Source,
    pub work_id: String,
    pub title: Option<String>,
    pub writer: Option<String>,
    pub user_id: Option<f64>,
    pub story: Option<String>,
    pub novel_type: Option<i32>,
    pub end: Option<i32>,
    pub genre_id: Option<String>,
    pub keyword: Option<String>,
    pub all_point: Option<f64>,
    pub global_point: Option<f64>,
    pub daily_point: Option<f64>,
    pub weekly_point: Option<f64>,
    pub monthly_point: Option<f64>,
    pub quarter_point: Option<f64>,
    pub general_all_no: Option<i32>,
    pub added_at: Option<f64>,
    pub last_episode_id: Option<i32>,
    pub viewed_at: Option<f64>,
    pub updated_at: Option<f64>,
    #[serde(deserialize_with = "flag")]
    #[prop(default)]
    pub is_private: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, JsObject)]
#[serde(rename_all = "camelCase", default)]
pub struct EpisodeMeta {
    pub index: i32,
    pub subtitle: Option<String>,
    pub url: Option<String>,
    pub update: Option<String>,
    pub revised: Option<String>,
    #[prop(default)]
    pub is_downloaded: bool,
}

/// A work, as far as it is known.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, JsObject)]
#[serde(rename_all = "camelCase", default)]
pub struct Work {
    pub source: Source,
    pub work_id: String,
    pub novel: Option<Novel>,
    pub episodes: Vec<EpisodeMeta>,
    /// The first episode the contents at hand lack, when the site has more of them.
    pub missing: Option<i32>,
    pub in_library: bool,
    pub last_read_episode: Option<i32>,
}

/// A work with saved episodes.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, JsObject)]
#[serde(rename_all = "camelCase", default)]
pub struct SavedWork {
    pub source: Source,
    pub work_id: String,
    pub success_count: i32,
    pub total_episodes: i32,
    pub novel: Novel,
}

/// The works with saved episodes: those with some, and those with every one.
#[derive(Clone, Debug, Default, PartialEq, JsObject)]
pub struct Saved {
    pub some: Vec<SavedWork>,
    pub all: Vec<SavedWork>,
}

/// A work whose episodes are being saved, or were not all.
#[derive(Clone, Debug, Default, PartialEq, Eq, JsObject)]
pub struct Saving {
    pub source: Source,
    pub work_id: String,
    pub title: String,
    /// So many of `total` are saved.
    pub current: i32,
    pub total: i32,
    /// Why it ended before all were; unset while it goes on.
    pub error: Option<String>,
}

/// What is another than before. A part that is unset is as it was.
#[derive(Clone, Debug, Default, PartialEq, JsObject)]
pub struct Changes {
    /// The works of the library.
    pub library: Option<Vec<Novel>>,
    /// The works that were read, the last one first.
    pub history: Option<Vec<Novel>>,
    pub saved: Option<Saved>,
    pub saving: Option<Vec<Saving>>,
    /// Each in the place of what was known of it.
    pub works: Vec<Work>,
    /// Why not all of it was done, when some of it may have been.
    pub error: Option<String>,
    /// The user stopped it on the way.
    pub stopped: bool,
}

/// How much is kept.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, JsObject)]
#[serde(rename_all = "camelCase", default)]
pub struct Stats {
    pub novels: f64,
    pub library: f64,
    pub history: f64,
    pub contents: f64,
    pub content_bytes: f64,
}

/// The works a site lists.
#[derive(Clone, Debug, Default, PartialEq, JsObject)]
pub struct Listed {
    pub novels: Vec<Novel>,
    pub has_more: bool,
    pub all_count: i32,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, JsObject)]
#[allow(clippy::struct_excessive_bools)] // Each is a box to tick.
pub struct SearchInput {
    #[prop(default)]
    pub source: Source,
    pub word: Option<String>,
    pub notword: Option<String>,
    #[prop(default)]
    pub title: bool,
    #[prop(default)]
    pub ex: bool,
    #[prop(default)]
    pub keyword: bool,
    #[prop(default)]
    pub wname: bool,
    pub genre_id: Option<String>,
    #[prop(rename = "type")]
    pub kind: Option<String>,
    pub order: Option<String>,
    pub serial_status: Option<String>,
    pub total_character_count_range: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Hash, JsObject)]
pub struct RankingInput {
    #[prop(default)]
    pub source: Source,
    /// What the site calls the ranking.
    pub path: String,
    #[prop(default)]
    pub only_ongoing: bool,
    pub genre_id: Option<String>,
}
