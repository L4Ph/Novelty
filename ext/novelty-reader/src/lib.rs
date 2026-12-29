//! The text of an episode: set, measured and drawn.
//!
//! The text itself never reaches TSX: it is taken from the works at hand.

mod page;
pub mod tategaki;

use novelty_works::shelf::{Key, Text};
use novelty_works::types::{Source, Work};
use novelty_works::works::at_hand;
use nsh_core::prelude::*;

use tategaki::layout::{Setting, set_once};

/// How an episode is set: `width` and `height` are the room for text.
#[derive(Clone, Copy, Debug, Default, PartialEq, JsObject)]
pub struct TextSetting {
    pub font_size: f32,
    pub line_height: f32,
    pub width: f32,
    pub height: f32,
    pub vertical: bool,
    pub ruby: bool,
    pub paged: bool,
}

impl From<TextSetting> for Setting {
    fn from(it: TextSetting) -> Self {
        Self {
            em: it.font_size,
            line_height: it.line_height,
            width: it.width,
            height: it.height,
            vertical: it.vertical,
            ruby_enabled: it.ruby,
            page_flip: it.paged,
        }
    }
}

/// How large an episode is once it is set.
#[derive(Clone, Copy, Debug, Default, PartialEq, JsObject)]
pub struct Extent {
    pub width: f32,
    pub height: f32,
    pub pages: u32,
}

/// An episode that is at hand. Its text stays in Rust, where it is set and drawn.
#[derive(Clone, Debug, Default, PartialEq, JsObject)]
pub struct Opened {
    /// The site has it with no text.
    pub empty: bool,
    /// The site did not answer, and this is what was saved before the work was revised.
    pub outdated: bool,
    /// The work, when it was asked for: more of its contents may have come with the text.
    pub work: Option<Work>,
}

fn at(source: Source, work_id: String, episode: i32) -> Option<std::rc::Rc<Text>> {
    let key: Key = (source, work_id);
    at_hand().ready(&key, episode)
}

/// The episodes that are read, for TSX.
#[module]
pub struct Reader;

#[module]
impl Reader {
    /// Gets the text of an episode and sets it, and tells of its work too when `with_work`.
    /// # Errors
    /// When it is neither saved nor to be had from the site.
    pub async fn open(
        source: Source,
        work_id: String,
        episode: i32,
        offline: bool,
        with_work: bool,
        setting: Option<TextSetting>,
    ) -> Result<Opened, String> {
        let (shelf, key) = (at_hand(), (source, work_id));
        let text = shelf.text(&key, episode, offline).await?;
        if let Some(setting) = setting.filter(|setting| setting.width > 0.0) {
            // Thousands of characters: not on the thread that answers the finger.
            let hybrid = text.hybrid.clone();
            let _ = blocking(move || set_once(&hybrid, &setting.into())).await;
        }
        let work = if with_work {
            shelf.work(&key).await.ok() // The text can be read without.
        } else {
            None
        };
        Ok(Opened {
            empty: text.is_empty(),
            outdated: text.outdated,
            work: work.map(|work| (*work).clone()),
        })
    }

    /// How large an episode that is open is, set like this.
    #[must_use]
    pub fn extent(
        source: Source,
        work_id: String,
        episode: i32,
        setting: TextSetting,
    ) -> Option<Extent> {
        let text = at(source, work_id, episode).filter(|text| !text.is_empty())?;
        let layout = set_once(&text.hybrid, &setting.into());
        Some(Extent {
            width: layout.content_width,
            height: layout.content_height,
            pages: u32::try_from(layout.pages.len()).unwrap_or(u32::MAX),
        })
    }

    /// The text of an episode that is open, as it is read out.
    #[must_use]
    pub fn spoken(source: Source, work_id: String, episode: i32) -> String {
        at(source, work_id, episode).map_or_else(String::new, |text| text.spoken())
    }
}

#[native_module("novelty-reader")]
fn native(registry: &mut Registry) {
    registry.module::<Reader>();
    registry.register::<page::EpisodeText>();
}
