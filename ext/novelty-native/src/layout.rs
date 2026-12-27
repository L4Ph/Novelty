//! Reader layout entry points (vertical and horizontal) built on `tategaki`.

use serde_json::Value;

use crate::content::from_hybrid;
use crate::tategaki;

/// Lays Hybrid JSON content out for the reader.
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
) -> Value {
    let elements = from_hybrid(hybrid).unwrap_or_default();
    if vertical {
        tategaki::layout_vertical(
            &elements,
            em,
            line_height,
            width,
            height,
            ruby_enabled,
            page_flip,
        )
    } else {
        tategaki::layout_horizontal(&elements, em, line_height, width, ruby_enabled)
    }
}
