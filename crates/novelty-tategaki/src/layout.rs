//! Reader layout entry points (vertical and horizontal) built on `tategaki`.

use std::collections::VecDeque;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::{Arc, Mutex, PoisonError};

use serde::{Serialize, Serializer};

use novelty_content::from_hybrid;

/// Two decimals are finer than a pixel, and a fraction of the text of an `f32`.
#[allow(clippy::trivially_copy_pass_by_ref)] // What serde calls it with.
fn short<S: Serializer>(value: &f32, to: S) -> Result<S::Ok, S::Error> {
    to.serialize_f64((f64::from(*value) * 100.0).round() / 100.0)
}

/// A piece of text to draw: a character, or a run of the Latin script.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Op {
    pub text: String,
    #[serde(serialize_with = "short")]
    pub x: f32,
    #[serde(serialize_with = "short")]
    pub y: f32,
    #[serde(serialize_with = "short")]
    pub size: f32,
    #[serde(flatten, skip_serializing_if = "Option::is_none")]
    pub turned: Option<Turned>,
}

/// Turned a quarter to the right, in a column.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Turned {
    pub rotate: bool,
    #[serde(serialize_with = "short")]
    pub scale: f32,
    #[serde(serialize_with = "short")]
    pub box_width: f32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Layout {
    pub width: f32,
    pub height: f32,
    pub content_width: f32,
    pub content_height: f32,
    pub pages: Vec<Vec<Op>>,
}

/// How an episode is set.
#[derive(Clone, Copy)]
pub struct Setting {
    pub em: f32,
    pub line_height: f32,
    pub width: f32,
    pub height: f32,
    pub vertical: bool,
    pub ruby_enabled: bool,
    pub page_flip: bool,
}

/// What a scroll view has to know of a layout.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Extent {
    content_width: f32,
    content_height: f32,
    pages: usize,
}

/// Episodes side by side, and those a finger goes back to, are not set twice.
const KEPT: usize = 24;
static SET: Mutex<VecDeque<(u64, Arc<Layout>)>> = Mutex::new(VecDeque::new());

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
        setting.line_height.max(1.0 + crate::RUBY_SCALE)
    } else {
        setting.line_height
    };
    if setting.vertical {
        crate::layout_vertical(
            &elements,
            setting.em,
            line_height,
            setting.width,
            setting.height,
            setting.ruby_enabled,
            setting.page_flip,
        )
    } else {
        crate::layout_horizontal(
            &elements,
            setting.em,
            line_height,
            setting.width,
            setting.ruby_enabled,
        )
    }
}

fn kept(hybrid: &str, setting: &Setting) -> Arc<Layout> {
    let key = key(hybrid, setting);
    let mut all = SET.lock().unwrap_or_else(PoisonError::into_inner);
    let found = all.iter().position(|(other, _)| *other == key);
    let entry = found
        .and_then(|at| all.remove(at))
        .unwrap_or_else(|| (key, Arc::new(set(hybrid, setting))));
    let layout = Arc::clone(&entry.1);
    all.push_front(entry);
    all.truncate(KEPT);
    layout
}

/// How large an episode is once it is set: `{ contentWidth, contentHeight, pages }`.
#[must_use]
pub fn extent(hybrid: &str, setting: &Setting) -> String {
    let layout = kept(hybrid, setting);
    serde_json::to_string(&Extent {
        content_width: layout.content_width,
        content_height: layout.content_height,
        pages: layout.pages.len(),
    })
    .unwrap_or_default()
}

/// What there is to draw between `from` and `to`, as `[[op]]`: along the way the text is read, or
/// of the pages with these numbers.
#[must_use]
pub fn between(hybrid: &str, setting: &Setting, from: f32, to: f32) -> String {
    let layout = kept(hybrid, setting);
    if setting.page_flip {
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Both are page numbers.
        let pages: Vec<&Vec<Op>> = layout
            .pages
            .iter()
            .skip(from.max(0.0) as usize)
            .take((to - from).max(0.0) as usize)
            .collect();
        return serde_json::to_string(&pages).unwrap_or_default();
    }
    let seen: Vec<Vec<&Op>> = layout
        .pages
        .iter()
        .map(|page| {
            page.iter()
                .filter(|op| {
                    let at = if setting.vertical { op.x } else { op.y };
                    // Ruby and a glyph at the edge reach past where they start.
                    at > op.size.mul_add(-4.0, from) && at < op.size.mul_add(4.0, to)
                })
                .collect()
        })
        .collect();
    serde_json::to_string(&seen).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_seen_is_part_of_the_whole_and_is_set_once() {
        let hybrid = r#"{"txt":"あいうえお\nかきくけこ\nさしすせそ","rb":[]}"#;
        let mut setting = Setting {
            em: 10.0,
            line_height: 1.5,
            width: 100.0,
            height: 100.0,
            vertical: false,
            ruby_enabled: true,
            page_flip: false,
        };
        let whole = between(hybrid, &setting, -1000.0, 1000.0);
        assert_eq!(
            whole,
            serde_json::to_string(&set(hybrid, &setting).pages).unwrap()
        );
        assert!(Arc::ptr_eq(
            &kept(hybrid, &setting),
            &kept(hybrid, &setting)
        ));
        // Far past the end there is nothing; the page is still there, empty.
        assert_eq!(between(hybrid, &setting, 900.0, 1000.0), "[[]]");
        assert!(extent(hybrid, &setting).contains(r#""pages":1"#));

        setting.vertical = true;
        setting.page_flip = true;
        setting.width = 20.0; // One column a page.
        assert!(extent(hybrid, &setting).contains(r#""pages":3"#));
        let second = between(hybrid, &setting, 1.0, 2.0);
        assert!(second.contains('か') && !second.contains('あ') && !second.contains('さ'));
        assert_eq!(between(hybrid, &setting, 3.0, 7.0), "[]");
    }
}
