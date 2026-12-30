//! A search of the library reads only what the database keeps.

use std::cell::RefCell;
use std::rc::Rc;
use std::time::Duration;

use futures_util::future::FutureExt;
use novelty_works::db::{self, queries};
use novelty_works::shelf::{Outside, Shelf};
use serde_json::Value;

async fn add(source: &str, work_id: &str, title: &str, writer: &str, story: &str) {
    let novel = serde_json::json!({
        "source": source,
        "workId": work_id,
        "title": title,
        "writer": writer,
        "story": story,
    });
    queries::upsert_novel(&novel.to_string()).await.unwrap();
    // The library keeps when a work was added, to the millisecond.
    std::thread::sleep(Duration::from_millis(5));
    queries::add_library(source, work_id).await.unwrap();
}

fn ids(json: &str) -> Vec<String> {
    let found: Value = serde_json::from_str(json).unwrap();
    found
        .as_array()
        .unwrap()
        .iter()
        .map(|novel| novel["workId"].as_str().unwrap().to_owned())
        .collect()
}

#[tokio::test]
async fn library_search_reads_only_the_library_and_matches_its_fields() {
    db::open_in_memory().await.unwrap();
    add("narou", "n1", "100%の異世界", "作者A", "冒険の話").await;
    add("narou", "n2", "1X0の物語", "作者B", "異世界と下線").await;
    add("kakuyomu", "k3", "1_0の話", "作者C", "カクヨム").await;
    add("narou", "n5", "100点の作品", "作者D", "点数").await;
    add("narou", "n6", "a\\b", "作者E", "記号").await;
    add("narou", "n7", "ab", "作者F", "記号なし").await;
    // Seen in a list, but not added to the library.
    let unlisted = serde_json::json!({
        "source": "narou",
        "workId": "n4",
        "title": "異世界の非登録",
        "writer": "作者G",
        "story": "ライブラリにない",
    });
    queries::upsert_novel(&unlisted.to_string()).await.unwrap();
    queries::add_history("narou", "n1", 2).await.unwrap();

    let found = queries::search_library("異世界").await.unwrap();
    assert_eq!(ids(&found), ["n2", "n1"]);
    assert_eq!(
        ids(&queries::search_library("作者A").await.unwrap()),
        ["n1"]
    );
    assert_eq!(ids(&queries::search_library("冒険").await.unwrap()), ["n1"]);
    assert_eq!(ids(&queries::search_library("1_0").await.unwrap()), ["k3"]);
    assert_eq!(ids(&queries::search_library("100%").await.unwrap()), ["n1"]);
    assert_eq!(ids(&queries::search_library("a\\b").await.unwrap()), ["n6"]);
    assert!(ids(&queries::search_library("  ").await.unwrap()).is_empty());
    assert!(ids(&queries::search_library("見つからない").await.unwrap()).is_empty());

    let asked = Rc::new(RefCell::new(Vec::new()));
    let shelf = Shelf::new(Outside {
        fetch: Box::new({
            let asked = Rc::clone(&asked);
            move |address| {
                asked.borrow_mut().push(address);
                async { Err("network".to_owned()) }.boxed_local()
            }
        }),
        later: Box::new(|_| {}),
    });
    let found = shelf.search_library("作者A").await.unwrap();
    assert_eq!(found.len(), 1);
    assert_eq!(
        (
            found[0].work_id.as_str(),
            found[0].last_episode_id,
            found[0].added_at.is_some()
        ),
        ("n1", Some(2), true)
    );
    assert!(shelf.search_library("").await.unwrap().is_empty());
    assert!(asked.borrow().is_empty());
}
