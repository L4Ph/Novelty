//! The works at hand, for TSX.

use std::cell::RefCell;

use futures_util::future::FutureExt;
use novelty_shelf::types::{
    Novel, Opened, RankingInput, SavedWork, SearchInput, Source, Work, Works,
};
use novelty_shelf::{Key, Outside, Text};
use novelty_tategaki::layout::{Setting, set_once};
use nsh_core::prelude::*;

/// The app's one shelf.
struct Held(novelty_shelf::Shelf);

impl Default for Held {
    fn default() -> Self {
        Self(novelty_shelf::Shelf::new(Outside {
            fetch: Box::new(|address| {
                async move {
                    let response = fetch(address).await?;
                    if response.ok() {
                        Ok(response.text())
                    } else {
                        Err(format!("HTTP {}", response.status()))
                    }
                }
                .boxed_local()
            }),
            later: Box::new(|task| {
                Owner::detached().run(|| {
                    spawn(task);
                });
            }),
        }))
    }
}

thread_local! {
    /// That shelf again, for what TSX calls without awaiting it: no global is to be had there.
    static LAST: RefCell<Option<novelty_shelf::Shelf>> = const { RefCell::new(None) };
}

pub fn at_hand() -> novelty_shelf::Shelf {
    if let Some(held) = try_global::<Held>() {
        let shelf = held.with_untracked(|held| held.0.clone());
        LAST.with_borrow_mut(|last| *last = Some(shelf.clone()));
        return shelf;
    }
    LAST.with_borrow(Clone::clone)
        .unwrap_or_else(|| Held::default().0)
}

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

/// The works at hand: from memory, else from the database, else from their site.
#[module]
pub struct Shelf;

const fn key(source: Source, work_id: String) -> Key {
    (source, work_id)
}

fn opened(episode: i32, text: &Text) -> Opened {
    Opened {
        episode,
        empty: text.is_empty(),
        outdated: text.outdated,
    }
}

#[module]
impl Shelf {
    /// What is known of a work, without asking its site.
    /// # Errors
    /// When the database cannot be read.
    pub async fn work(source: Source, work_id: String) -> Result<Work, String> {
        let work = at_hand().work(&key(source, work_id)).await?;
        Ok((*work).clone())
    }

    /// Asks the site for a work and the start of its contents.
    /// # Errors
    /// When the site does not answer.
    pub async fn refresh(source: Source, work_id: String) -> Result<(), String> {
        at_hand().refresh(&key(source, work_id)).await
    }

    /// Asks for the next part of a work's contents.
    /// # Errors
    /// When the site does not answer.
    pub async fn more(source: Source, work_id: String) -> Result<(), String> {
        at_hand().more(&key(source, work_id)).await
    }

    /// Asks for what is missing of a work's contents up to an episode.
    /// # Errors
    /// When the site does not answer.
    pub async fn contents(source: Source, work_id: String, up_to: i32) -> Result<(), String> {
        at_hand().contents(&key(source, work_id), up_to).await
    }

    /// Gets the text of an episode that is read, and sets it.
    /// # Errors
    /// When it is neither saved nor to be had from the site.
    pub async fn open(
        source: Source,
        work_id: String,
        episode: i32,
        offline: bool,
        setting: Option<TextSetting>,
    ) -> Result<Opened, String> {
        let text = at_hand()
            .text(&key(source, work_id), episode, offline)
            .await?;
        if let Some(setting) = setting.filter(|setting| setting.width > 0.0) {
            // Thousands of characters: not on the thread that answers the finger.
            let hybrid = text.hybrid.clone();
            let _ = blocking(move || set_once(&hybrid, &setting.into())).await;
        }
        Ok(opened(episode, &text))
    }

    /// Gets an episode ready that is likely to be read next. It is not saved.
    pub async fn ahead(source: Source, work_id: String, episode: i32) {
        at_hand().ahead(&key(source, work_id), episode).await;
    }

    /// How large an episode that is open is, set like this.
    #[must_use]
    pub fn extent(
        source: Source,
        work_id: String,
        episode: i32,
        setting: TextSetting,
    ) -> Option<Extent> {
        let text = at_hand().ready(&key(source, work_id), episode)?;
        if text.is_empty() {
            return None;
        }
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
        at_hand()
            .ready(&key(source, work_id), episode)
            .map_or_else(String::new, |text| text.spoken())
    }

    /// Saves an episode; false when the site does not give it.
    /// # Errors
    /// When the database cannot be written.
    pub async fn save(source: Source, work_id: String, episode: i32) -> Result<bool, String> {
        at_hand().save(&key(source, work_id), episode).await
    }

    /// Deletes the saved text of an episode.
    /// # Errors
    /// When the database cannot be written.
    pub async fn forget(source: Source, work_id: String, episode: i32) -> Result<(), String> {
        at_hand().forget(&key(source, work_id), episode).await
    }

    /// The works of the library.
    /// # Errors
    /// When the database cannot be read.
    pub async fn library() -> Result<Vec<Novel>, String> {
        at_hand().library().await
    }

    /// Adds a work to the library.
    /// # Errors
    /// When the database cannot be written.
    pub async fn add(source: Source, work_id: String) -> Result<(), String> {
        at_hand().add(&key(source, work_id)).await
    }

    /// Removes a work from the library.
    /// # Errors
    /// When the database cannot be written.
    pub async fn remove(source: Source, work_id: String, with_saved: bool) -> Result<(), String> {
        at_hand().remove(&key(source, work_id), with_saved).await
    }

    /// The works that were read, the last one first.
    /// # Errors
    /// When the database cannot be read.
    pub async fn history() -> Result<Vec<Novel>, String> {
        at_hand().history().await
    }

    /// Notes that an episode is read.
    /// # Errors
    /// When the database cannot be written.
    pub async fn read(source: Source, work_id: String, episode: i32) -> Result<(), String> {
        at_hand().read(&key(source, work_id), episode).await
    }

    /// Takes a work out of the history.
    /// # Errors
    /// When the database cannot be written.
    pub async fn unread(source: Source, work_id: String) -> Result<(), String> {
        at_hand().unread(&key(source, work_id)).await
    }

    /// The works with every episode saved, or those with some.
    /// # Errors
    /// When the database cannot be read.
    pub async fn saved(all: bool) -> Result<Vec<SavedWork>, String> {
        at_hand().saved(all).await
    }

    /// The first pages of a ranking.
    /// # Errors
    /// When the site does not answer.
    pub async fn ranking(input: RankingInput, pages: i32) -> Result<Works, String> {
        at_hand().ranking(&input, pages).await
    }

    /// A page of what a search finds.
    /// # Errors
    /// When the site does not answer.
    pub async fn search(query: SearchInput, page: i32) -> Result<Works, String> {
        at_hand().search(&query, page).await
    }

    /// The works of a writer on Narou.
    /// # Errors
    /// When the site does not answer.
    pub async fn author(user_id: i64) -> Result<Vec<Novel>, String> {
        at_hand().author(user_id).await
    }
}
