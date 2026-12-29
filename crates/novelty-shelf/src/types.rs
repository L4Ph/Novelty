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

/// The works a site lists.
#[derive(Clone, Debug, Default, PartialEq, JsObject)]
pub struct Works {
    pub novels: Vec<Novel>,
    pub has_more: bool,
    pub all_count: i32,
}

/// An episode that is at hand. Its text stays in Rust, where it is set and drawn.
#[derive(Clone, Debug, Default, PartialEq, Eq, JsObject)]
pub struct Opened {
    pub episode: i32,
    /// The site has it with no text.
    pub empty: bool,
    /// The site did not answer, and this is what was saved before the work was revised.
    pub outdated: bool,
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
