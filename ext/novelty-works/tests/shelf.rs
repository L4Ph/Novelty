//! What is asked of the sites, and what is not asked twice.

use std::cell::RefCell;
use std::rc::Rc;

use futures_util::future::{FutureExt, LocalBoxFuture, join};
use novelty_works::db::queries;
use novelty_works::shelf::{Key, OFFLINE, Outside, Shelf};
use novelty_works::types::{RankingInput, Source};

const TOC: &str = r#"<div class="p-eplist__sublist"><a href="/n1/1/" class="p-eplist__subtitle">始まり</a><div class="p-eplist__update">2026/01/01 00:00</div></div>"#;

/// A site that notes what it is asked, and does what is put off when it is told to.
#[derive(Clone, Default)]
struct Site {
    asked: Rc<RefCell<Vec<String>>>,
    down: Rc<RefCell<bool>>,
    later: Rc<RefCell<Vec<LocalBoxFuture<'static, ()>>>>,
}

impl Site {
    fn shelf(&self) -> Shelf {
        let (site, later) = (self.clone(), Rc::clone(&self.later));
        Shelf::new(Outside {
            fetch: Box::new(move |address| {
                site.asked.borrow_mut().push(address.clone());
                let down = *site.down.borrow();
                async move {
                    tokio::task::yield_now().await; // As far away as anything here is.
                    if down {
                        return Err("HTTP 503".to_owned());
                    }
                    Ok(answer(&address))
                }
                .boxed_local()
            }),
            later: Box::new(move |task| later.borrow_mut().push(task)),
        })
    }

    /// What was asked since the last time, by the ends of the addresses.
    fn asked(&self) -> Vec<String> {
        let all = std::mem::take(&mut *self.asked.borrow_mut());
        all.iter()
            .map(|address| {
                let end = address.split("n1/").nth(1);
                end.map_or_else(|| "list".to_owned(), str::to_owned)
            })
            .collect()
    }

    async fn settle(&self) {
        let tasks = std::mem::take(&mut *self.later.borrow_mut());
        for task in tasks {
            task.await;
        }
    }
}

fn answer(address: &str) -> String {
    if address.contains("novelapi") {
        return r#"[{"allcount":1},{"ncode":"N1","title":"作","story":"あらすじ","general_all_no":150}]"#
            .to_owned();
    }
    if address.ends_with("/n1/") || address.contains("?p=") {
        return TOC.to_owned();
    }
    r#"<div class="p-novel__text"><p>本文<ruby>漢字<rt>かんじ</rt></ruby></p></div>"#.to_owned()
}

fn work() -> Key {
    (Source::Narou, "n1".to_owned())
}

// One test: the database is the process's.
#[tokio::test]
async fn a_work_is_asked_for_once_and_kept() {
    novelty_works::db::open_in_memory().await.unwrap();
    let site = Site::default();
    let shelf = site.shelf();
    let key = work();
    let ranking = RankingInput {
        path: "dailypoint".to_owned(),
        ..RankingInput::default()
    };

    // A work seen in a list is known before its page is asked for, and is not in the database.
    let listed = shelf.ranking(&ranking, 1).await.unwrap();
    assert_eq!(listed.novels[0].work_id, "n1");
    assert!(!listed.has_more);
    shelf.ranking(&ranking, 1).await.unwrap();
    assert_eq!(site.asked(), ["list"]);
    let seen = shelf.work(&key).await.unwrap();
    assert_eq!(
        seen.novel.as_ref().unwrap().story.as_deref(),
        Some("あらすじ")
    );
    assert!(seen.episodes.is_empty() && !seen.in_library);

    shelf.refresh(&key).await.unwrap();
    assert_eq!(site.asked(), ["list", ""]);
    let started = shelf.work(&key).await.unwrap();
    assert_eq!((started.episodes[0].index, started.missing), (1, Some(2)));

    // Looked ahead, an episode is at hand and not saved; read, it is saved without being asked for.
    shelf.ahead(&key, 1).await;
    assert_eq!(site.asked(), ["1/"]);
    assert!(shelf.ready(&key, 1).is_some() && shelf.ready(&key, 2).is_none());
    assert!(shelf.saved(false).await.unwrap().is_empty());
    let text = shelf.text(&key, 1, false).await.unwrap();
    assert!(text.spoken().contains("本文漢字（かんじ）"));
    site.settle().await;
    assert_eq!(site.asked(), Vec::<String>::new());
    assert_eq!(shelf.saved(false).await.unwrap()[0].success_count, 1);
    assert!(shelf.work(&key).await.unwrap().episodes[0].is_downloaded);
    let written = queries::novel("narou", "n1").await.unwrap();
    assert!(written.contains(r#""isDownloaded":true"#)); // Not in memory alone.

    // Two that are past the saved contents ask for the next part once between them.
    let _ = join(shelf.text(&key, 101, false), shelf.text(&key, 102, false)).await;
    let mut asked = site.asked();
    asked.sort();
    assert_eq!(asked, ["101/", "102/", "?p=2"]);
    site.settle().await;

    // Another shelf has nothing at hand: what was read is in the database, and nothing else is.
    let site = Site::default();
    let shelf = site.shelf();
    assert!(shelf.text(&key, 101, true).await.is_ok());
    assert_eq!(shelf.text(&key, 7, true).await.unwrap_err(), OFFLINE);
    assert_eq!(site.asked(), Vec::<String>::new());

    // What failed is asked for again, and a save says that it failed.
    *site.down.borrow_mut() = true;
    assert!(
        shelf
            .text(&key, 8, false)
            .await
            .unwrap_err()
            .contains("HTTP 503")
    );
    assert!(!shelf.save(&key, 8).await.unwrap());
    *site.down.borrow_mut() = false;
    site.asked();
    assert!(shelf.save(&key, 8).await.unwrap());
    assert!(site.asked().contains(&"8/".to_owned()));

    // The library and the history.
    shelf.add(&key).await.unwrap();
    shelf.read(&key, 8).await.unwrap();
    let now = shelf.work(&key).await.unwrap();
    assert!(now.in_library && now.last_read_episode == Some(8));
    assert_eq!(shelf.library().await.unwrap()[0].last_episode_id, Some(8));
    shelf.forget(&key, 8).await.unwrap();
    assert!(shelf.ready(&key, 8).is_none());
    assert_eq!(shelf.text(&key, 8, true).await.unwrap_err(), OFFLINE);

    // Every episode of a work, until it is stopped after its third.
    let told = RefCell::new(Vec::new());
    let stop_at_three = || {
        let saving = shelf.saving();
        told.borrow_mut().push(saving.first().map(|it| it.current));
        if saving.iter().any(|it| it.current == 3) {
            shelf.stop_saving(&key);
        }
    };
    assert!(!shelf.save_all(&key, stop_at_three).await.unwrap());
    assert_eq!(*told.borrow(), [Some(0), Some(1), Some(2), Some(3), None]);
    assert!(shelf.saving().is_empty());

    // One that fails stays, with why, until it is tried again.
    *site.down.borrow_mut() = true;
    assert!(shelf.save_all(&key, || ()).await.is_err());
    assert!(shelf.saving()[0].error.is_some());
}
