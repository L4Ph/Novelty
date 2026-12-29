//! The shelf, held to a model of it: a few sets of numbers that say what the user has. Whatever is
//! done, in whatever order, with the site up or down, the two agree; and a shelf that starts anew
//! on the same database knows what the old one did.

use std::cell::Cell;
use std::collections::{BTreeMap, BTreeSet};
use std::rc::Rc;

use futures_util::future::{FutureExt, LocalBoxFuture};
use novelty_works::shelf::{Key, Outside, Shelf};
use novelty_works::types::{RankingInput, Source};
use proptest::prelude::*;

/// Three episodes, and a short story.
const WORKS: [(&str, i32); 2] = [("n1", 3), ("n2", 1)];

#[derive(Clone, Copy, Debug)]
enum Act {
    /// Both works are seen in a list.
    List,
    Refresh(usize),
    Open(usize, i32, bool),
    Ahead(usize, i32),
    Save(usize, i32),
    SaveAll(usize),
    Forget(usize, i32),
    Add(usize),
    Remove(usize, bool),
    Read(usize, i32),
    Unread(usize),
    /// The site answers, or does not.
    Site(bool),
    /// The author revises every episode.
    Revise,
    /// The app starts anew.
    Restart,
}

fn act() -> impl Strategy<Value = Act> {
    let episode = || (0..WORKS.len()).prop_flat_map(|work| (Just(work), 1..=WORKS[work].1));
    let work = || 0..WORKS.len();
    let rarely = || proptest::bool::weighted(0.25);
    prop_oneof![
        1 => Just(Act::List),
        5 => work().prop_map(Act::Refresh),
        4 => (episode(), rarely()).prop_map(|((w, e), offline)| Act::Open(w, e, offline)),
        1 => episode().prop_map(|(w, e)| Act::Ahead(w, e)),
        3 => episode().prop_map(|(w, e)| Act::Save(w, e)),
        1 => work().prop_map(Act::SaveAll),
        2 => episode().prop_map(|(w, e)| Act::Forget(w, e)),
        2 => work().prop_map(Act::Add),
        2 => (work(), any::<bool>()).prop_map(|(w, saved)| Act::Remove(w, saved)),
        2 => episode().prop_map(|(w, e)| Act::Read(w, e)),
        1 => work().prop_map(Act::Unread),
        2 => rarely().prop_map(|down| Act::Site(!down)),
        3 => Just(Act::Revise),
        1 => Just(Act::Restart),
    ]
}

#[derive(Default)]
struct Site {
    down: Cell<bool>,
    revision: Cell<u32>,
}

impl Site {
    fn answer(&self, address: &str) -> Result<String, String> {
        if self.down.get() {
            return Err("HTTP 503".to_owned());
        }
        let revision = self.revision.get();
        let entry = |(id, episodes): (&str, i32)| {
            let kind = if episodes == 1 { 2 } else { 1 };
            format!(
                r#"{{"ncode":"{}","title":"{id}","noveltype":{kind},"end":0,"general_all_no":{episodes}}}"#,
                id.to_uppercase()
            )
        };
        if address.contains("novelapi") {
            let asked: Vec<String> = WORKS
                .into_iter()
                .filter(|(id, _)| !address.contains("ncode=") || address.contains(id))
                .map(entry)
                .collect();
            return Ok(format!(
                r#"[{{"allcount":{}}},{}]"#,
                asked.len(),
                asked.join(",")
            ));
        }
        if address.ends_with("/n1/") {
            let revised = if revision == 0 {
                String::new()
            } else {
                format!(r#"<span title="2026/02/{revision:02} 00:00 改稿">（改）</span>"#)
            };
            let entries: Vec<String> = (1..=3)
                .map(|i| {
                    format!(
                        r#"<div class="p-eplist__sublist"><a href="/n1/{i}/" class="p-eplist__subtitle">話{i}</a><div class="p-eplist__update">2026/01/01 00:00{revised}</div></div>"#
                    )
                })
                .collect();
            return Ok(entries.concat());
        }
        Ok(format!(
            r#"<div class="p-novel__text"><p>{} 第{revision}稿</p></div>"#,
            address
                .trim_end_matches('/')
                .rsplit(".com/")
                .next()
                .unwrap()
        ))
    }

    fn shelf(self: &Rc<Self>, later: &Later) -> Shelf {
        let (site, later) = (Rc::clone(self), Rc::clone(later));
        Shelf::new(Outside {
            fetch: Box::new(move |address| {
                let answer = site.answer(&address);
                async move { answer }.boxed_local()
            }),
            later: Box::new(move |task| later.borrow_mut().push(task)),
        })
    }
}

type Later = Rc<std::cell::RefCell<Vec<LocalBoxFuture<'static, ()>>>>;

/// What the user has.
#[derive(Clone, Debug, Default, PartialEq)]
struct Model {
    library: BTreeSet<usize>,
    /// The episode each work was last read at.
    history: BTreeMap<usize, i32>,
    /// The text of each episode that is saved.
    saved: BTreeMap<(usize, i32), String>,
}

fn key(work: usize) -> Key {
    (Source::Narou, WORKS[work].0.to_owned())
}

/// The database is the process's: one at a time.
static TURN: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[allow(clippy::too_many_lines)] // One arm for each thing there is to do.
async fn run(acts: Vec<Act>) -> Result<(), TestCaseError> {
    let _turn = TURN.lock().await;
    novelty_works::db::open_in_memory().await.unwrap();
    let site = Rc::new(Site::default());
    let later = Later::default();
    let mut shelf = site.shelf(&later);
    let mut model = Model::default();
    // The works asked for since the author last revised them.
    let mut current = BTreeSet::new();
    let fail = |e: String| TestCaseError::fail(e);

    for act in acts {
        // The screens offer nothing for a work of which nothing is known.
        let known = match act {
            Act::Open(w, ..)
            | Act::Ahead(w, _)
            | Act::Save(w, _)
            | Act::SaveAll(w)
            | Act::Forget(w, _)
            | Act::Add(w)
            | Act::Remove(w, _)
            | Act::Read(w, _)
            | Act::Unread(w) => shelf.work(&key(w)).await.map_err(fail)?.novel.is_some(),
            _ => true,
        };
        if !known {
            continue;
        }
        let up = !site.down.get();
        match act {
            Act::List => {
                let listed = shelf.ranking(&RankingInput::default(), 1).await;
                prop_assert!(listed.is_ok() || !up, "{listed:?}");
            }
            Act::Refresh(w) => {
                let refreshed = shelf.refresh(&key(w)).await;
                prop_assert_eq!(refreshed.is_ok(), up);
                if up {
                    current.insert(w);
                }
            }
            Act::Open(w, e, offline) => match shelf.text(&key(w), e, offline).await {
                Ok(text) => {
                    let had = model.saved.insert((w, e), text.spoken());
                    if let Some(had) = had.filter(|_| offline) {
                        // As was saved, or a later one that was got ready.
                        prop_assert!(
                            had <= text.spoken(),
                            "{had} was saved, not {}",
                            text.spoken()
                        );
                    }
                    // Of a short story the site does not say when it was revised.
                    if up && !offline && WORKS[w].1 > 1 && current.contains(&w) {
                        let now = format!("第{}稿", site.revision.get());
                        prop_assert!(text.spoken().contains(&now), "{} is old", text.spoken());
                    }
                }
                Err(e) => prop_assert!(
                    !model.saved.contains_key(&(w, e_of(act))) && (offline || !up),
                    "{act:?}: {e}"
                ),
            },
            Act::Ahead(w, e) => shelf.ahead(&key(w), e).await,
            Act::Save(w, e) => {
                if shelf.save(&key(w), e).await.map_err(fail)? {
                    let text = shelf.text(&key(w), e, true).await.map_err(fail)?;
                    model.saved.insert((w, e), text.spoken());
                } else {
                    prop_assert!(!up, "{act:?} was not saved");
                }
            }
            Act::SaveAll(w) => {
                let done = shelf.save_all(&key(w), || ()).await;
                prop_assert!(done == Ok(true) || !up, "{done:?}");
                for e in 1..=WORKS[w].1 {
                    let text = shelf.text(&key(w), e, true).await;
                    prop_assert!(text.is_ok() || !up, "{act:?} left {e} out");
                    if let Ok(text) = text {
                        model.saved.insert((w, e), text.spoken());
                    }
                }
            }
            Act::Forget(w, e) => {
                shelf.forget(&key(w), e).await.map_err(fail)?;
                model.saved.remove(&(w, e));
            }
            Act::Add(w) => {
                shelf.add(&key(w)).await.map_err(fail)?;
                model.library.insert(w);
            }
            Act::Remove(w, with_saved) => {
                shelf.remove(&key(w), with_saved).await.map_err(fail)?;
                model.library.remove(&w);
                if with_saved {
                    model.saved.retain(|(other, _), _| *other != w);
                }
            }
            Act::Read(w, e) => {
                shelf.read(&key(w), e).await.map_err(fail)?;
                model.history.insert(w, e);
            }
            Act::Unread(w) => {
                shelf.unread(&key(w)).await.map_err(fail)?;
                model.history.remove(&w);
            }
            Act::Site(answers) => site.down.set(!answers),
            Act::Revise => {
                site.revision.set(site.revision.get() + 1);
                current.clear();
            }
            Act::Restart => shelf = site.shelf(&later),
        }
        let tasks = std::mem::take(&mut *later.borrow_mut());
        for task in tasks {
            task.await;
        }

        let anew = site.shelf(&Later::default());
        prop_assert_eq!(&seen(&shelf).await, &model, "after {:?}", act);
        prop_assert_eq!(&seen(&anew).await, &model, "anew after {:?}", act);
        for w in 0..WORKS.len() {
            let (old, new) = (shelf.work(&key(w)).await, anew.work(&key(w)).await);
            let (old, new) = (old.map_err(fail)?, new.map_err(fail)?);
            if new.novel.is_some() {
                prop_assert_eq!(old, new, "what is in memory of a work, after {:?}", act);
            }
        }
    }
    Ok(())
}

const fn e_of(act: Act) -> i32 {
    match act {
        Act::Open(_, e, _) => e,
        _ => 0,
    }
}

/// Found by the test below, which may take a while to come upon them again.
#[tokio::test]
async fn a_text_is_as_old_as_it_is_and_the_contents_as_new() {
    use Act::{Ahead, Open, Refresh, Revise, Save};
    // One saved before its first revision was taken for the revised one.
    let first = vec![
        Refresh(0),
        Save(0, 1),
        Revise,
        Refresh(0),
        Open(0, 1, false),
    ];
    // One had before a revision took the date of the contents back with it.
    let back = vec![
        Refresh(0),
        Revise,
        Refresh(0),
        Ahead(0, 3),
        Revise,
        Refresh(0),
        Open(0, 3, true),
    ];
    for acts in [first, back] {
        run(acts).await.unwrap();
    }
}

/// What a shelf says the user has.
async fn seen(shelf: &Shelf) -> Model {
    let at = |id: &str| WORKS.iter().position(|(other, _)| *other == id).unwrap();
    let mut seen = Model::default();
    for novel in shelf.library().await.unwrap() {
        seen.library.insert(at(&novel.work_id));
    }
    for novel in shelf.history().await.unwrap() {
        seen.history
            .insert(at(&novel.work_id), novel.last_episode_id.unwrap());
    }
    let mut counted = 0;
    for all in [false, true] {
        for it in shelf.saved(all).await.unwrap() {
            assert_eq!(all, it.success_count == WORKS[at(&it.work_id)].1);
            counted += it.success_count;
        }
    }
    for (w, (_, episodes)) in WORKS.iter().enumerate() {
        let work = shelf.work(&key(w)).await.unwrap();
        assert_eq!(work.in_library, seen.library.contains(&w));
        assert_eq!(work.last_read_episode, seen.history.get(&w).copied());
        for e in 1..=*episodes {
            let marked = work
                .episodes
                .iter()
                .any(|it| it.index == e && it.is_downloaded);
            // On a shelf of its own: to look is not to have it at hand.
            let text = Rc::new(Site::default()).shelf(&Later::default());
            if let Ok(text) = text.text(&key(w), e, true).await {
                assert!(marked, "{w} {e} is saved, and no mark says so");
                seen.saved.insert((w, e), text.spoken());
            } else {
                assert!(!marked, "{w} {e} is marked, and is not saved");
            }
        }
    }
    assert_eq!(usize::try_from(counted).unwrap(), seen.saved.len());
    seen
}

proptest! {
    #[test]
    fn the_shelf_has_what_the_user_has(acts in proptest::collection::vec(act(), 1..30)) {
        let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        runtime.block_on(run(acts))?;
    }
}
