//! Vertical/horizontal typesetting engine ported from the Flutter `tategaki` package.

#![allow(clippy::cast_precision_loss)]

pub mod class;
pub mod glyph;
pub mod horizontal;
pub mod layout;
mod line;
pub mod orientation;
pub mod orientation_data;
pub mod parser;
pub mod vertical;

pub use horizontal::layout_horizontal;
pub use parser::{Token, parse_text, tokens_from_elements};
pub(crate) const RUBY_SCALE: f32 = 0.5;

pub use vertical::layout_vertical;
