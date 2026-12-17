//! Vertical text rendering: font shaping and rasterization into a glyph
//! atlas, then two wgpu pipelines (glyph quads and SDF rounded rects).
//!
//! The library is `no_std` + `alloc` throughout: shaping, rasterization, the
//! atlas, scene building, the wgpu renderer and PNG encoding need no standard
//! library. Host helpers (reading a font file, PNG output to disk, the CLI)
//! live in the `render_page` binary.

#![no_std]

extern crate alloc;

pub mod atlas;
pub mod font;
pub mod gpu;
pub mod png;
pub mod scene;
