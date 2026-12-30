//! What TSX asks for.
//!
//! Whatever changes something answers with what is another now ([`Changes`]): TSX puts it in the
//! place it has for it, and asks for nothing twice. What takes several steps takes them in here.

use std::cell::RefCell;

use futures_util::future::FutureExt;
use nsh_core::prelude::*;

use crate::db;
use crate::shelf::{Key, Outside, Shelf};
use crate::types::{Changes, Listed, Novel, RankingInput, Saved, SearchInput, Source, Stats};

/// The app's one shelf.
struct Held(Shelf);

impl Default for Held {
    fn default() -> Self {
        Self(Shelf::new(Outside {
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
    static LAST: RefCell<Option<Shelf>> = const { RefCell::new(None) };
}

/// The works at hand.
#[must_use]
pub fn at_hand() -> Shelf {
    if let Some(held) = try_global::<Held>() {
        let shelf = held.with_untracked(|held| held.0.clone());
        LAST.with_borrow_mut(|last| *last = Some(shelf.clone()));
        return shelf;
    }
    LAST.with_borrow(Clone::clone)
        .unwrap_or_else(|| Held::default().0)
}

/// What there is to tell of.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Part {
    Library,
    History,
    Saved,
}

async fn saved(shelf: &Shelf) -> Result<Saved, String> {
    Ok(Saved {
        some: shelf.saved(false).await?,
        all: shelf.saved(true).await?,
    })
}

/// These parts as they are now, and a work.
async fn now(parts: &[Part], key: Option<&Key>) -> Result<Changes, String> {
    let shelf = at_hand();
    let mut changes = Changes::default();
    if parts.contains(&Part::Library) {
        changes.library = Some(shelf.library().await?);
    }
    if parts.contains(&Part::History) {
        changes.history = Some(shelf.history().await?);
    }
    if parts.contains(&Part::Saved) {
        changes.saved = Some(saved(&shelf).await?);
    }
    if let Some(key) = key {
        changes.works.push((*shelf.work(key).await?).clone());
    }
    Ok(changes)
}

/// The same after something that may have failed when some of it was done.
async fn after(done: Result<(), String>, parts: &[Part], key: &Key) -> Result<Changes, String> {
    let error = done.err();
    let changes = now(parts, Some(key)).await;
    let mut changes = changes.map_err(|e| error.clone().unwrap_or(e))?;
    changes.error = error;
    Ok(changes)
}

/// The works, for TSX. Whatever changes them answers with what is another now.
#[module]
pub struct Works;

#[module]
impl Works {
    /// Opens what is kept, an older version's too, and tells what is in it. When that fails, the
    /// error is the report.
    /// # Errors
    /// When the database cannot be opened or brought up to date.
    pub async fn start() -> Result<Changes, String> {
        db::open_default()
            .await
            .map_err(|e| db::migration_error().unwrap_or(e))?;
        at_hand().clear();
        now(&[Part::Library, Part::History], None).await
    }

    /// Where the report of a failed start is.
    #[must_use]
    pub fn report_path() -> Option<String> {
        db::error_report_path_string()
    }

    /// What is known of a work, without asking its site.
    /// # Errors
    /// When the database cannot be read.
    pub async fn work(source: Source, work_id: String) -> Result<Changes, String> {
        now(&[], Some(&(source, work_id))).await
    }

    /// Asks the site for a work and the start of its contents, and gets the episode ready that is
    /// likely to be read.
    /// # Errors
    /// When the database cannot be read.
    pub async fn refresh(source: Source, work_id: String) -> Result<Changes, String> {
        let (shelf, key) = (at_hand(), (source, work_id));
        let done = shelf.refresh(&key).await;
        let changes = after(done, &[Part::Library, Part::History], &key).await?;
        if changes.error.is_none() {
            let place = changes
                .works
                .first()
                .and_then(|work| work.last_read_episode);
            shelf.ahead_later(key, place.unwrap_or(1));
        }
        Ok(changes)
    }

    /// Asks for the next part of a work's contents.
    /// # Errors
    /// When the site does not answer.
    pub async fn more(source: Source, work_id: String) -> Result<Changes, String> {
        let key = (source, work_id);
        at_hand().more(&key).await?;
        now(&[], Some(&key)).await
    }

    /// Asks for what is missing of a work's contents up to an episode.
    /// # Errors
    /// When the database cannot be read.
    pub async fn contents(source: Source, work_id: String, up_to: i32) -> Result<Changes, String> {
        let key = (source, work_id);
        let done = at_hand().contents(&key, up_to).await;
        after(done, &[], &key).await
    }

    /// Adds a work to the library.
    /// # Errors
    /// When the database cannot be written.
    pub async fn add(source: Source, work_id: String) -> Result<Changes, String> {
        let key = (source, work_id);
        at_hand().add(&key).await?;
        now(&[Part::Library], Some(&key)).await
    }

    /// Removes a work from the library.
    /// # Errors
    /// When the database cannot be written.
    pub async fn remove(
        source: Source,
        work_id: String,
        with_saved: bool,
    ) -> Result<Changes, String> {
        let key = (source, work_id);
        at_hand().remove(&key, with_saved).await?;
        now(&[Part::Library, Part::Saved], Some(&key)).await
    }

    /// Notes that an episode is read.
    /// # Errors
    /// When the database cannot be written.
    pub async fn read(source: Source, work_id: String, episode: i32) -> Result<Changes, String> {
        let key = (source, work_id);
        at_hand().read(&key, episode).await?;
        now(&[Part::Library, Part::History], Some(&key)).await
    }

    /// Takes a work out of the history.
    /// # Errors
    /// When the database cannot be written.
    pub async fn unread(source: Source, work_id: String) -> Result<Changes, String> {
        let key = (source, work_id);
        at_hand().unread(&key).await?;
        now(&[Part::Library, Part::History], Some(&key)).await
    }

    /// The works with saved episodes.
    /// # Errors
    /// When the database cannot be read.
    pub async fn saved() -> Result<Changes, String> {
        now(&[Part::Saved], None).await
    }

    /// Saves an episode.
    /// # Errors
    /// When the site does not give it, or the database cannot be written.
    pub async fn save(source: Source, work_id: String, episode: i32) -> Result<Changes, String> {
        let key = (source, work_id);
        if !at_hand().save(&key, episode).await? {
            return Err(
                "サイトから本文を読み込めませんでした。時間をおいてもう一度お試しください。"
                    .to_owned(),
            );
        }
        now(&[Part::Saved], Some(&key)).await
    }

    /// Saves every episode of a work, telling on the way how far it is. It ends after the episode
    /// it is at once it is stopped.
    /// # Errors
    /// When the database cannot be read.
    pub async fn save_all(
        source: Source,
        work_id: String,
        #[args(changes)] progress: Callback<Changes>,
    ) -> Result<Changes, String> {
        let (shelf, key) = (at_hand(), (source, work_id));
        let tell = || {
            progress.post(Changes {
                saving: Some(shelf.saving()),
                ..Changes::default()
            });
        };
        let done = shelf.save_all(&key, tell).await;
        let stopped = done == Ok(false);
        let mut changes = after(done.map(|_| ()), &[Part::Saved], &key).await?;
        changes.saving = Some(shelf.saving());
        changes.stopped = stopped;
        Ok(changes)
    }

    /// Stops saving every episode of a work. What is saved stays.
    #[must_use]
    pub fn stop_saving(source: Source, work_id: String) -> Changes {
        let shelf = at_hand();
        shelf.stop_saving(&(source, work_id));
        Changes {
            saving: Some(shelf.saving()),
            ..Changes::default()
        }
    }

    /// Deletes the saved text of an episode.
    /// # Errors
    /// When the database cannot be written.
    pub async fn forget(source: Source, work_id: String, episode: i32) -> Result<Changes, String> {
        let key = (source, work_id);
        at_hand().forget(&key, episode).await?;
        now(&[Part::Saved], Some(&key)).await
    }

    /// The first pages of a ranking.
    /// # Errors
    /// When the site does not answer.
    pub async fn ranking(input: RankingInput, pages: i32) -> Result<Listed, String> {
        at_hand().ranking(&input, pages).await
    }

    /// A page of what a search finds.
    /// # Errors
    /// When the site does not answer.
    pub async fn search(query: SearchInput, page: i32) -> Result<Listed, String> {
        at_hand().search(&query, page).await
    }

    /// The library works whose title, writer or story contains `word`, newest first.
    /// # Errors
    /// When the database cannot be read.
    pub async fn search_library(word: String) -> Result<Vec<Novel>, String> {
        at_hand().search_library(&word).await
    }

    /// The works of a writer on Narou.
    /// # Errors
    /// When the site does not answer.
    pub async fn author(user_id: i64) -> Result<Vec<Novel>, String> {
        at_hand().author(user_id).await
    }

    /// Lets the user save a copy of all that is kept: where it is, or nothing when they did not.
    /// # Errors
    /// When it cannot be written.
    pub async fn back_up(name: String) -> Result<Option<String>, String> {
        db::backup::export(&name).await
    }

    /// Lets the user pick a copy, and puts it in the place of all that is kept: what is in it, or
    /// nothing when they picked none.
    /// # Errors
    /// When it is no copy of this app's, or cannot be put in place. What was kept stays then.
    pub async fn restore() -> Result<Option<Changes>, String> {
        if !db::backup::restore().await? {
            return Ok(None);
        }
        at_hand().clear();
        now(&[Part::Library, Part::History, Part::Saved], None)
            .await
            .map(Some)
    }

    /// How much is kept.
    /// # Errors
    /// When the database cannot be read.
    pub async fn stats() -> Result<Stats, String> {
        let json = db::queries::stats().await?;
        serde_json::from_str(&json).map_err(|e| e.to_string())
    }
}
