//! Reader layout entry points (vertical and horizontal) built on `tategaki`.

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

/// Lays Hybrid JSON content out for the reader, and gives the `Layout` as JSON.
#[must_use]
#[allow(clippy::too_many_arguments)]
pub fn layout(
    hybrid: &str,
    em: f32,
    line_height: f32,
    width: f32,
    height: f32,
    vertical: bool,
    ruby_enabled: bool,
    page_flip: bool,
) -> String {
    let elements = from_hybrid(hybrid).unwrap_or_default();
    // Ruby stands between two lines, so there has to be room for it.
    let line_height = if ruby_enabled {
        line_height.max(1.0 + crate::RUBY_SCALE)
    } else {
        line_height
    };
    let layout = if vertical {
        crate::layout_vertical(
            &elements,
            em,
            line_height,
            width,
            height,
            ruby_enabled,
            page_flip,
        )
    } else {
        crate::layout_horizontal(&elements, em, line_height, width, ruby_enabled)
    };
    serde_json::to_string(&layout).unwrap_or_default()
}
