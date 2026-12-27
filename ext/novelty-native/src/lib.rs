//! Novelty's Rust side: vertical typesetting for the TSX reader.

use nsh_core::prelude::*;
use serde_json::json;
use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{GlyphKind, LayoutParams, layout_vertical};

/// Vertical typesetting exposed to TSX.
#[module]
pub struct Typesetter;

#[module]
impl Typesetter {
    /// Lays `text` out vertically and returns a JSON page of glyph placements.
    ///
    /// Shape: `{ width, height, pages: [[{ ch, kind, x, y, size }]] }`.
    #[must_use]
    #[allow(clippy::needless_pass_by_value)]
    pub fn layout(text: String, em: f32, column_height: f32, columns_per_page: u32) -> String {
        let params = LayoutParams {
            em,
            column_height,
            columns_per_page: columns_per_page as usize,
            ..LayoutParams::default()
        };
        let inlines = parse_inline(&text);
        let layout = layout_vertical(&inlines, &params);
        let pages: Vec<_> = layout
            .pages
            .iter()
            .map(|page| {
                page.glyphs
                    .iter()
                    .map(|g| {
                        json!({
                            "ch": g.ch.to_string(),
                            "kind": match g.kind { GlyphKind::Base => "base", GlyphKind::Ruby => "ruby" },
                            "x": g.center_x,
                            "y": g.top_y,
                            "size": g.size,
                        })
                    })
                    .collect::<Vec<_>>()
            })
            .collect();
        json!({
            "width": layout.width,
            "height": layout.height,
            "pages": pages,
        })
        .to_string()
    }
}

#[native_module("novelty-native")]
fn native(registry: &mut Registry) {
    registry.module::<Typesetter>();
}
