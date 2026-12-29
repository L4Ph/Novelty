//! Reader layout entry points (vertical and horizontal) built on `tategaki`.

use std::collections::VecDeque;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use novelty_works::content::from_hybrid;

/// A piece of text to draw: a character, or a run of the Latin script.
#[derive(Debug, PartialEq)]
pub struct Op {
    pub text: String,
    pub x: f32,
    pub y: f32,
    pub size: f32,
    /// Turned a quarter to the right, in a column, and drawn so large.
    pub turned: Option<f32>,
}

#[derive(Debug, PartialEq)]
pub struct Layout {
    pub content_width: f32,
    pub content_height: f32,
    pub pages: Vec<Vec<Op>>,
}

/// How an episode is set.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Setting {
    pub em: f32,
    pub line_height: f32,
    pub width: f32,
    pub height: f32,
    pub vertical: bool,
    pub ruby_enabled: bool,
    pub page_flip: bool,
}

/// Episodes side by side, and those a finger goes back to, are not set twice.
const KEPT: usize = 32;
type Kept = VecDeque<(u64, Arc<Layout>)>;
static SET: Mutex<Kept> = Mutex::new(VecDeque::new());

fn all_set() -> MutexGuard<'static, Kept> {
    SET.lock().unwrap_or_else(PoisonError::into_inner)
}

fn key(hybrid: &str, setting: &Setting) -> u64 {
    let mut hasher = DefaultHasher::new();
    hybrid.hash(&mut hasher);
    for length in [
        setting.em,
        setting.line_height,
        setting.width,
        setting.height,
    ] {
        length.to_bits().hash(&mut hasher);
    }
    (setting.vertical, setting.ruby_enabled, setting.page_flip).hash(&mut hasher);
    hasher.finish()
}

fn set(hybrid: &str, setting: &Setting) -> Layout {
    let elements = from_hybrid(hybrid).unwrap_or_default();
    // Ruby stands between two lines, so there has to be room for it.
    let line_height = if setting.ruby_enabled {
        setting.line_height.max(1.0 + crate::tategaki::RUBY_SCALE)
    } else {
        setting.line_height
    };
    if setting.vertical {
        crate::tategaki::layout_vertical(
            &elements,
            setting.em,
            line_height,
            setting.width,
            setting.height,
            setting.ruby_enabled,
            setting.page_flip,
        )
    } else {
        crate::tategaki::layout_horizontal(
            &elements,
            setting.em,
            line_height,
            setting.width,
            setting.ruby_enabled,
        )
    }
}

/// An episode as it is set, from memory if it was set this way before. It may be asked for on any
/// thread: the lock is not held while one is set.
#[must_use]
pub fn set_once(hybrid: &str, setting: &Setting) -> Arc<Layout> {
    let key = key(hybrid, setting);
    let take = |all: &mut Kept| {
        let at = all.iter().position(|(other, _)| *other == key)?;
        all.remove(at)
    };
    let found = take(&mut all_set());
    let entry = found.unwrap_or_else(|| (key, Arc::new(set(hybrid, setting))));
    let layout = Arc::clone(&entry.1);
    let mut all = all_set();
    take(&mut all); // Another thread may have been faster.
    all.push_front(entry);
    all.truncate(KEPT);
    layout
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_episode_is_set_once_for_each_way_to_set_it() {
        let hybrid = r#"{"txt":"あいうえお","rb":[]}"#;
        let setting = Setting {
            em: 10.0,
            line_height: 1.5,
            width: 100.0,
            height: 100.0,
            ..Setting::default()
        };
        let first = set_once(hybrid, &setting);
        assert!(Arc::ptr_eq(&first, &set_once(hybrid, &setting)));
        assert_eq!(*first, set(hybrid, &setting));
        let larger = Setting {
            em: 12.0,
            ..setting
        };
        assert!(!Arc::ptr_eq(&first, &set_once(hybrid, &larger)));
    }
}
