//! The works at hand: from memory, else from the database, else from the site.

use std::cell::{Cell, RefCell};
use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use crate::content::{Element, from_hybrid};
use crate::db::queries;
use futures_util::future::{FutureExt, LocalBoxFuture, Shared, join};
use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::recent::Recent;
use crate::sites::{self, part_of};
use crate::types::{
    EpisodeMeta, Listed, Novel, RankingInput, SavedWork, Saving, SearchInput, Source, Work,
};

pub const OFFLINE: &str = "オフライン";
pub const NOT_FOUND: &str = "作品が見つかりませんでした";

/// A work by its site and its id there.
pub type Key = (Source, String);
type Loading<T> = Shared<LocalBoxFuture<'static, Result<T, String>>>;
type Texts = Recent<(Key, i32), Loading<Rc<Text>>>;

/// What the shelf needs of the app around it.
pub struct Outside {
    /// The text at an address.
    pub fetch: Box<dyn Fn(String) -> LocalBoxFuture<'static, Result<String, String>>>,
    /// Goes on with something nobody waits for.
    pub later: Box<dyn Fn(LocalBoxFuture<'static, ()>)>,
}

/// The text of an episode.
#[derive(Debug, Default)]
pub struct Text {
    pub hybrid: String,
    /// The site did not answer, and this is what was saved before.
    pub outdated: bool,
    revised: Option<String>,
    title: Option<String>,
    url: Option<String>,
    saved: Cell<bool>,
}

impl Text {
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.hybrid.is_empty() || self.hybrid == "[]" || self.hybrid == EMPTY
    }

    /// As it is read out: ruby after its base, as in 漢字（かんじ）.
    #[must_use]
    pub fn spoken(&self) -> String {
        let elements = from_hybrid(&self.hybrid).unwrap_or_default();
        elements
            .into_iter()
            .map(|element| match element {
                Element::Text(text) | Element::Kenten { base: text, .. } => text,
                Element::Ruby { base, ruby } if ruby.is_empty() => base,
                Element::Ruby { base, ruby } => format!("{base}（{ruby}）"),
                Element::NewLine => "\n".to_owned(),
            })
            .collect()
    }
}

const EMPTY: &str = r#"{"txt":"","rb":[]}"#;

/// A handle: clones are the same shelf.
#[derive(Clone)]
pub struct Shelf(Rc<Inner>);

struct Inner {
    outside: Outside,
    works: RefCell<Recent<Key, Rc<Work>>>,
    /// As the sites gave them, for those the database may not have yet.
    listed: RefCell<Recent<Key, Rc<Value>>>,
    /// Those the database is known to have.
    stored: RefCell<HashSet<Key>>,
    texts: RefCell<Texts>,
    rankings: RefCell<Recent<(RankingInput, i32), Rc<Listed>>>,
    /// Parts of tables of contents on their way: neighbors ask for the same one.
    parts: RefCell<HashMap<(Key, i32), Loading<()>>>,
    /// Works whose episodes are being saved, or were not all, each with the number of its run.
    saving: RefCell<Vec<(u32, Saving)>>,
    /// Counts what was written, to tell a read that something changed in the meantime.
    writes: Cell<u32>,
}

fn parsed<T: DeserializeOwned>(json: &str) -> Result<T, String> {
    serde_json::from_str(json).map_err(|e| e.to_string())
}

fn unread(what: &str, e: &str) -> String {
    format!("読み込めませんでした: {what}: {e}")
}

fn is_short(work: &Work) -> Option<bool> {
    work.novel.as_ref().map(|novel| novel.novel_type == Some(2))
}

fn meta_of(work: &Work, episode: i32) -> Option<&EpisodeMeta> {
    work.episodes.iter().find(|meta| meta.index == episode)
}

/// The first episode missing from a saved table of contents.
fn first_missing(episodes: &[EpisodeMeta]) -> i32 {
    let mut next = 1;
    for meta in episodes {
        if meta.index != next {
            break;
        }
        next += 1;
    }
    next
}

impl Shelf {
    #[must_use]
    pub fn new(outside: Outside) -> Self {
        Self(Rc::new(Inner {
            outside,
            works: RefCell::new(Recent::new(32)),
            listed: RefCell::new(Recent::new(400)),
            stored: RefCell::default(),
            texts: RefCell::new(Recent::new(64)),
            rankings: RefCell::new(Recent::new(100)),
            parts: RefCell::default(),
            saving: RefCell::default(),
            writes: Cell::new(0),
        }))
    }

    async fn fetch(&self, address: String) -> Result<String, String> {
        (self.0.outside.fetch)(address)
            .await
            .map_err(|e| unread("通信", &e))
    }

    fn changed(&self, key: &Key) {
        self.0.writes.set(self.0.writes.get().wrapping_add(1));
        self.0.works.borrow_mut().forget(|other| other == key);
    }

    /// What was written of a work is changed in the one at hand: a long one is slow to read again.
    fn note(&self, key: &Key, change: impl FnOnce(&mut Work)) {
        let at_hand = self.0.works.borrow_mut().get(key);
        self.changed(key);
        if let Some(mut work) = at_hand {
            change(Rc::make_mut(&mut work));
            self.0.works.borrow_mut().put(key.clone(), work);
        }
    }

    /// Another database is open: nothing at hand is of it.
    pub fn clear(&self) {
        self.0.writes.set(self.0.writes.get().wrapping_add(1));
        self.0.works.borrow_mut().forget(|_| true);
        self.0.stored.borrow_mut().clear();
        self.0.texts.borrow_mut().forget(|_| true);
    }

    fn remember(&self, novels: Vec<Value>) -> Vec<Novel> {
        novels
            .into_iter()
            .filter_map(|raw| {
                let novel: Novel = serde_json::from_value(raw.clone()).ok()?;
                let key = (novel.source, novel.work_id.clone());
                self.0.listed.borrow_mut().put(key, Rc::new(raw));
                Some(novel)
            })
            .collect()
    }

    // ------------------------------------------------------------------ works

    /// What is known of a work. One that was only seen in a list has no episodes yet.
    ///
    /// # Errors
    /// When the database cannot be read.
    pub async fn work(&self, key: &Key) -> Result<Rc<Work>, String> {
        let at_hand = self.0.works.borrow_mut().get(key);
        if let Some(work) = at_hand {
            return Ok(work);
        }
        let writes = self.0.writes.get();
        let mut work: Work = parsed(&queries::novel(key.0.id(), &key.1).await?)?;
        (work.source, work.work_id) = key.clone();
        if work.novel.is_none() {
            let listed = self.0.listed.borrow_mut().get(key);
            work.novel = listed.and_then(|raw| serde_json::from_value((*raw).clone()).ok());
        } else {
            self.0.stored.borrow_mut().insert(key.clone());
        }
        let missing = first_missing(&work.episodes);
        let all = work.novel.as_ref().and_then(|novel| novel.general_all_no);
        work.missing = (is_short(&work) == Some(false) && Some(missing) <= all).then_some(missing);
        let work = Rc::new(work);
        if self.0.writes.get() == writes {
            self.0.works.borrow_mut().put(key.clone(), Rc::clone(&work));
        }
        Ok(work)
    }

    /// Puts a work that was only seen in a list into the database.
    async fn settle(&self, key: &Key) -> Result<(), String> {
        self.work(key).await?;
        if self.0.stored.borrow().contains(key) {
            return Ok(());
        }
        let listed = self.0.listed.borrow_mut().get(key);
        if let Some(raw) = listed {
            queries::upsert_novel(&raw.to_string()).await?;
            self.0.stored.borrow_mut().insert(key.clone());
            self.changed(key);
        }
        Ok(())
    }

    async fn narou_part(&self, key: &Key, part: i32, short: bool) -> Result<Vec<Value>, String> {
        let address = sites::narou_part(&key.1, part);
        if short {
            return Ok(vec![serde_json::json!({ "index": 1, "url": address })]);
        }
        let html = self.fetch(address).await?;
        Ok(match crate::sites::pages::narou_parse_episodes(&html) {
            Value::Array(episodes) => episodes,
            _ => Vec::new(),
        })
    }

    async fn kakuyomu_contents(&self, key: &Key, page: &str) -> Result<Vec<Value>, String> {
        let first = crate::sites::pages::kakuyomu_parse_first_episode(page, &key.1)
            .map_err(|e| unread("目次", &e))?;
        let address = sites::work(key.0, &key.1);
        let html = self
            .fetch(format!("{address}/episodes/{first}/episode_sidebar"))
            .await?;
        Ok(match crate::sites::pages::kakuyomu_parse_toc(&html) {
            Value::Array(episodes) => episodes,
            _ => Vec::new(),
        })
    }

    async fn write_contents(&self, key: &Key, episodes: Vec<Value>) -> Result<(), String> {
        if !episodes.is_empty() {
            let json = Value::Array(episodes).to_string();
            queries::set_toc(key.0.id(), &key.1, &json).await?;
        }
        self.changed(key);
        Ok(())
    }

    /// Asks the site for a work and the start of its contents, both at once where it can.
    ///
    /// # Errors
    /// When the site does not answer. A work it no longer has is marked so.
    pub async fn refresh(&self, key: &Key) -> Result<(), String> {
        let (info, contents) = match key.0 {
            Source::Narou => {
                let short = self.work(key).await.ok().and_then(|work| is_short(&work));
                let info = async {
                    let text = self.fetch(sites::work(key.0, &key.1)).await?;
                    let found = sites::read_narou_list(&text).map_err(|e| unread("作品", &e))?;
                    found
                        .novels
                        .into_iter()
                        .next()
                        .ok_or_else(|| NOT_FOUND.to_owned())
                };
                if let Some(short) = short {
                    join(info, self.narou_part(key, 1, short)).await
                } else {
                    let info = info.await;
                    let short = info.as_ref().is_ok_and(|novel| novel["novelType"] == 2);
                    let contents = self.narou_part(key, 1, short).await;
                    (info, contents)
                }
            }
            Source::Kakuyomu => {
                let page = self.fetch(sites::work(key.0, &key.1)).await?;
                let info = crate::sites::pages::kakuyomu_parse_work(&page, &key.1)
                    .map_err(|e| unread("作品", &e));
                (info, self.kakuyomu_contents(key, &page).await)
            }
        };
        match info {
            Err(e) if e == NOT_FOUND => {
                queries::mark_private(key.0.id(), &key.1).await?;
                self.changed(key);
                Ok(())
            }
            Err(e) => Err(e),
            Ok(novel) => {
                queries::upsert_novel(&novel.to_string()).await?;
                self.remember(vec![novel]);
                self.changed(key);
                self.write_contents(key, contents?).await
            }
        }
    }

    /// The part of the contents an episode is in, asked for once however many wait for it.
    async fn part(&self, key: &Key, part: i32) -> Result<(), String> {
        let id = (key.clone(), part);
        let coming = self.0.parts.borrow().get(&id).cloned();
        let coming = coming.unwrap_or_else(|| {
            let (this, key) = (self.clone(), key.clone());
            let asked = async move {
                let short = this.work(&key).await.ok().and_then(|work| is_short(&work));
                let found = match key.0 {
                    Source::Narou => this.narou_part(&key, part, short == Some(true)).await?,
                    Source::Kakuyomu => {
                        let page = this.fetch(sites::work(key.0, &key.1)).await?;
                        this.kakuyomu_contents(&key, &page).await?
                    }
                };
                this.write_contents(&key, found).await
            };
            let asked = asked.boxed_local().shared();
            self.0.parts.borrow_mut().insert(id.clone(), asked.clone());
            asked
        });
        let result = coming.await;
        self.0.parts.borrow_mut().remove(&id);
        result
    }

    /// The next part of a work's contents.
    ///
    /// # Errors
    /// When the site does not answer.
    pub async fn more(&self, key: &Key) -> Result<(), String> {
        let missing = first_missing(&self.work(key).await?.episodes);
        self.part(key, part_of(key.0, missing)).await
    }

    /// All of a work's contents up to an episode.
    ///
    /// # Errors
    /// When the site does not answer.
    pub async fn contents(&self, key: &Key, up_to: i32) -> Result<(), String> {
        loop {
            let missing = first_missing(&self.work(key).await?.episodes);
            if missing > up_to {
                return Ok(());
            }
            self.more(key).await?;
            if first_missing(&self.work(key).await?.episodes) == missing {
                return Ok(()); // The site has no more of it than this.
            }
        }
    }

    // ------------------------------------------------------------------ texts

    async fn ask(&self, key: &Key, meta: &EpisodeMeta, short: bool) -> Result<Text, String> {
        let address = match key.0 {
            Source::Narou => sites::narou_episode(&key.1, meta.index, short),
            Source::Kakuyomu => meta
                .url
                .clone()
                .ok_or_else(|| unread("本文", "話のURLがありません"))?,
        };
        let html = self.fetch(address.clone()).await?;
        let (hybrid, title) = sites::read_episode(key.0, short, &html);
        Ok(Text {
            hybrid,
            title,
            url: Some(address),
            revised: meta.revised.clone(),
            ..Text::default()
        })
    }

    async fn saved_text(key: &Key, episode: i32) -> Option<Text> {
        let json = queries::get_episode(key.0.id(), &key.1, i64::from(episode))
            .await
            .ok()?;
        let row: Value = parsed(&json).ok()?;
        let text = Text {
            hybrid: row["content"].as_str()?.to_owned(),
            revised: row["revisedAt"].as_str().map(str::to_owned),
            saved: Cell::new(true),
            ..Text::default()
        };
        (!text.is_empty()).then_some(text)
    }

    /// The text of an episode: at hand, saved, or asked for.
    async fn at_hand(&self, key: &Key, episode: i32, offline: bool) -> Result<Rc<Text>, String> {
        let mut work = self.work(key).await.unwrap_or_default();
        if !offline && work.novel.is_some() && meta_of(&work, episode).is_none() {
            // The number alone still finds most texts.
            if self.part(key, part_of(key.0, episode)).await.is_ok() {
                work = self.work(key).await.unwrap_or(work);
            }
        }
        let short = is_short(&work) == Some(true);
        let meta = meta_of(&work, episode)
            .cloned()
            .unwrap_or_else(|| EpisodeMeta {
                index: episode,
                ..EpisodeMeta::default()
            });
        let current = |text: &Text| meta.revised.is_none() || text.revised == meta.revised;
        let id = (key.clone(), episode);
        let coming = self.0.texts.borrow_mut().get(&id);
        if let Some(coming) = coming
            && let Ok(text) = coming.await
            && (offline || current(&text))
        {
            return Ok(text);
        }
        let (this, key, wanted) = (self.clone(), key.clone(), meta.clone());
        let loading = async move {
            let saved = Self::saved_text(&key, episode).await;
            let up_to_date = saved
                .as_ref()
                .is_some_and(|text| wanted.revised.is_none() || text.revised == wanted.revised);
            if offline || up_to_date {
                return saved.map(Rc::new).ok_or_else(|| OFFLINE.to_owned());
            }
            match (this.ask(&key, &wanted, short).await, saved) {
                (Ok(text), _) => Ok(Rc::new(text)),
                (Err(_), Some(text)) => Ok(Rc::new(Text {
                    outdated: true,
                    ..text
                })),
                (Err(e), None) => Err(e),
            }
        };
        let loading = loading.boxed_local().shared();
        self.0.texts.borrow_mut().put(id.clone(), loading.clone());
        let result = loading.await;
        if result.is_err() {
            self.0.texts.borrow_mut().forget(|other| *other == id);
        }
        result
    }

    async fn write_text(&self, key: &Key, episode: i32, text: &Text) -> Result<(), String> {
        if text.saved.replace(true) {
            return Ok(());
        }
        let written = async {
            self.settle(key).await?;
            queries::save_episode(
                key.0.id(),
                &key.1,
                i64::from(episode),
                &text.hybrid,
                text.revised.as_deref(),
                text.title.as_deref(),
                text.url.as_deref(),
                None,
            )
            .await
        }
        .await;
        if written.is_err() {
            text.saved.set(false);
            self.changed(key);
            return written;
        }
        // One that is not in the contents yet is, from now on.
        let listed = self.0.works.borrow_mut().get(key);
        if listed.is_some_and(|work| meta_of(&work, episode).is_none()) {
            self.changed(key);
        }
        self.note(key, |work| {
            if let Some(meta) = work.episodes.iter_mut().find(|meta| meta.index == episode) {
                meta.is_downloaded = true;
            }
        });
        written
    }

    /// The text of an episode that is read. It is saved while it is read.
    ///
    /// # Errors
    /// When it is neither saved nor to be had from the site.
    pub async fn text(&self, key: &Key, episode: i32, offline: bool) -> Result<Rc<Text>, String> {
        let text = self.at_hand(key, episode, offline).await?;
        if !text.saved.get() && !text.is_empty() {
            let (this, key, text) = (self.clone(), key.clone(), Rc::clone(&text));
            (self.0.outside.later)(
                async move {
                    if let Err(e) = this.write_text(&key, episode, &text).await {
                        eprintln!("an episode was not saved: {e}");
                    }
                }
                .boxed_local(),
            );
        }
        Ok(text)
    }

    /// Gets an episode ready that is likely to be read next. It is in memory alone: a work that
    /// was only looked at is not one with saved episodes.
    pub async fn ahead(&self, key: &Key, episode: i32) {
        let _ = self.at_hand(key, episode, false).await; // Asked for again when it is read.
    }

    /// Saves an episode; false when the site does not give it.
    ///
    /// # Errors
    /// When the database cannot be written.
    pub async fn save(&self, key: &Key, episode: i32) -> Result<bool, String> {
        match self.at_hand(key, episode, false).await {
            Ok(text) if !text.outdated => {
                self.write_text(key, episode, &text).await?;
                Ok(true)
            }
            _ => Ok(false),
        }
    }

    /// The text of an episode if it is at hand now, to be set and drawn.
    #[must_use]
    pub fn ready(&self, key: &Key, episode: i32) -> Option<Rc<Text>> {
        let coming = self.0.texts.borrow_mut().get(&(key.clone(), episode))?;
        coming.peek()?.as_ref().ok().cloned()
    }

    /// Deletes the saved text of an episode.
    ///
    /// # Errors
    /// When the database cannot be written.
    pub async fn forget(&self, key: &Key, episode: i32) -> Result<(), String> {
        queries::delete_episode_content(key.0.id(), &key.1, i64::from(episode)).await?;
        let id = (key.clone(), episode);
        self.0.texts.borrow_mut().forget(|other| *other == id);
        self.changed(key);
        Ok(())
    }

    // -------------------------------------------------- every episode of a work

    /// The works whose episodes are being saved, or were not all.
    #[must_use]
    pub fn saving(&self) -> Vec<Saving> {
        let saving = self.0.saving.borrow();
        saving.iter().map(|(_, it)| it.clone()).collect()
    }

    /// Changes a run of saving; false once it was stopped.
    fn saves(&self, run: u32, change: impl FnOnce(&mut Saving)) -> bool {
        let mut saving = self.0.saving.borrow_mut();
        let it = saving.iter_mut().find(|(other, _)| *other == run);
        it.map(|(_, it)| change(it)).is_some()
    }

    pub fn stop_saving(&self, key: &Key) {
        let mut saving = self.0.saving.borrow_mut();
        saving.retain(|(_, it)| (it.source, &it.work_id) != (key.0, &key.1));
    }

    /// Saves every episode of a work, one after another, until it is stopped. `tell` is called
    /// whenever `saving` is another. False when it was stopped.
    ///
    /// # Errors
    /// When the contents cannot be had, or the database cannot be written.
    pub async fn save_all(&self, key: &Key, tell: impl Fn()) -> Result<bool, String> {
        let novel = self.work(key).await?.novel.clone().unwrap_or_default();
        let total = novel.general_all_no.unwrap_or(1);
        self.stop_saving(key); // What is left of the last time.
        let run = self.0.writes.get().wrapping_add(1);
        self.0.writes.set(run);
        self.0.saving.borrow_mut().push((
            run,
            Saving {
                source: key.0,
                work_id: key.1.clone(),
                title: novel.title.unwrap_or_else(|| key.1.clone()),
                current: 0,
                total,
                error: None,
            },
        ));
        tell();
        let ended = self.save_each(key, run, total, &tell).await;
        let to_its_end = self.saves(run, |_| ());
        let error = match &ended {
            Ok(0) => None,
            Ok(failures) => Some(format!("{failures}話を保存できませんでした")),
            Err(_) => Some("保存できませんでした".to_owned()),
        };
        if error.is_some() {
            self.saves(run, |it| it.error = error);
        } else {
            self.0
                .saving
                .borrow_mut()
                .retain(|(other, _)| *other != run);
        }
        tell();
        ended.map(|_| to_its_end)
    }

    /// How many the site did not give.
    async fn save_each(
        &self,
        key: &Key,
        run: u32,
        total: i32,
        tell: &impl Fn(),
    ) -> Result<i32, String> {
        self.contents(key, total).await?;
        let mut failures = 0;
        for episode in 1..=total {
            if !self.saves(run, |_| ()) {
                break;
            }
            if !self.save(key, episode).await? {
                failures += 1;
            } else if self.saves(run, |it| it.current += 1) {
                tell();
            }
        }
        Ok(failures)
    }

    /// Gets an episode ready that is likely to be read next, while something else goes on.
    pub fn ahead_later(&self, key: Key, episode: i32) {
        let this = self.clone();
        (self.0.outside.later)(async move { this.ahead(&key, episode).await }.boxed_local());
    }

    // ------------------------------------------------- the library and history

    /// # Errors
    /// When the database cannot be read.
    pub async fn library(&self) -> Result<Vec<Novel>, String> {
        parsed(&queries::library().await?)
    }

    /// The library works whose title, writer or story contains `word`, newest first.
    ///
    /// # Errors
    /// When the database cannot be read.
    pub async fn search_library(&self, word: &str) -> Result<Vec<Novel>, String> {
        parsed(&queries::search_library(word).await?)
    }

    /// # Errors
    /// When the database cannot be written.
    pub async fn add(&self, key: &Key) -> Result<(), String> {
        self.settle(key).await?;
        queries::add_library(key.0.id(), &key.1).await?;
        self.changed(key);
        Ok(())
    }

    /// # Errors
    /// When the database cannot be written.
    pub async fn remove(&self, key: &Key, with_saved: bool) -> Result<(), String> {
        queries::remove_library(key.0.id(), &key.1, with_saved).await?;
        if with_saved {
            self.0.texts.borrow_mut().forget(|(other, _)| other == key);
        }
        self.changed(key);
        Ok(())
    }

    /// # Errors
    /// When the database cannot be read.
    pub async fn history(&self) -> Result<Vec<Novel>, String> {
        parsed(&queries::history().await?)
    }

    /// Notes that an episode is read.
    ///
    /// # Errors
    /// When the database cannot be written.
    pub async fn read(&self, key: &Key, episode: i32) -> Result<(), String> {
        self.settle(key).await?;
        queries::add_history(key.0.id(), &key.1, i64::from(episode)).await?;
        self.note(key, |work| work.last_read_episode = Some(episode));
        Ok(())
    }

    /// # Errors
    /// When the database cannot be written.
    pub async fn unread(&self, key: &Key) -> Result<(), String> {
        queries::delete_history(key.0.id(), &key.1).await?;
        self.changed(key);
        Ok(())
    }

    /// The works with saved episodes: all of them, or some.
    ///
    /// # Errors
    /// When the database cannot be read.
    pub async fn saved(&self, all: bool) -> Result<Vec<SavedWork>, String> {
        parsed(&queries::download_summaries(if all { 2 } else { 1 }).await?)
    }

    // ------------------------------------------------------------------ lists

    fn works_of(&self, found: sites::Listed) -> Listed {
        Listed {
            has_more: found.has_more,
            all_count: found.all_count,
            novels: self.remember(found.novels),
        }
    }

    /// The first pages of a ranking, each asked for once.
    ///
    /// # Errors
    /// When the site does not answer.
    pub async fn ranking(&self, input: &RankingInput, pages: i32) -> Result<Listed, String> {
        let mut all = Listed {
            has_more: true,
            ..Listed::default()
        };
        let mut seen = HashSet::new();
        for page in 1..=pages {
            if !all.has_more {
                break;
            }
            let id = (input.clone(), page);
            let at_hand = self.0.rankings.borrow_mut().get(&id);
            let works = if let Some(works) = at_hand {
                works
            } else {
                let text = self.fetch(sites::ranking(input, page)).await?;
                let found = sites::read_ranking(input, page, &text)
                    .map_err(|e| unread("ランキング", &e))?;
                let works = Rc::new(self.works_of(found));
                self.0.rankings.borrow_mut().put(id, Rc::clone(&works));
                works
            };
            all.has_more = works.has_more;
            // A work may move to the next page while the list is read.
            let fresh = works
                .novels
                .iter()
                .filter(|novel| seen.insert(novel.work_id.clone()));
            all.novels.extend(fresh.cloned());
        }
        Ok(all)
    }

    /// # Errors
    /// When the site does not answer.
    pub async fn search(&self, query: &SearchInput, page: i32) -> Result<Listed, String> {
        let text = self.fetch(sites::search(query, page)).await?;
        sites::read_search(query.source, &text)
            .map(|found| self.works_of(found))
            .map_err(|e| unread("検索", &e))
    }

    /// The works of a writer on Narou.
    ///
    /// # Errors
    /// When the site does not answer.
    pub async fn author(&self, user_id: i64) -> Result<Vec<Novel>, String> {
        let text = self.fetch(sites::author(user_id)).await?;
        sites::read_narou_list(&text)
            .map(|found| self.remember(found.novels))
            .map_err(|e| unread("作者", &e))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn contents_are_asked_for_from_their_first_gap() {
        let saved = |indexes: &[i32]| {
            let episodes: Vec<EpisodeMeta> = indexes
                .iter()
                .map(|&index| EpisodeMeta {
                    index,
                    ..EpisodeMeta::default()
                })
                .collect();
            first_missing(&episodes)
        };
        assert_eq!([saved(&[]), saved(&[1, 2]), saved(&[1, 2, 201])], [1, 3, 3]);
    }
}
