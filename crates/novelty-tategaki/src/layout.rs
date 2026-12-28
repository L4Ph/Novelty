//! Reader layout entry points (vertical and horizontal) built on `tategaki`.

use serde_json::Value;

use novelty_content::from_hybrid;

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
    // Ruby stands between two lines, so there has to be room for it.
    let line_height = if ruby_enabled {
        line_height.max(1.0 + crate::RUBY_SCALE)
    } else {
        line_height
    };
    if vertical {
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
    }
}
