//! Vertical text rendering: font shaping and rasterization into a glyph
//! atlas, then two wgpu pipelines (glyph quads and SDF rounded rects).
//!
//! Without the `std` feature the crate is `no_std` + `alloc`: shaping,
//! rasterization, the atlas and the scene (GPU instance lists) are available;
//! the wgpu host entry point and PNG output require `std`.

#![cfg_attr(not(feature = "std"), no_std)]

extern crate alloc;

pub mod atlas;
pub mod font;
pub mod scene;

#[cfg(feature = "std")]
pub mod gpu;

/// Encode RGBA8 pixels as PNG.
///
/// # Errors
///
/// Returns an error when the file cannot be created or encoded.
#[cfg(feature = "std")]
pub fn write_png(
    path: impl AsRef<std::path::Path>,
    width: u32,
    height: u32,
    rgba: &[u8],
) -> Result<(), String> {
    let file = std::fs::File::create(path).map_err(|e| alloc::format!("create png: {e}"))?;
    let mut encoder = png::Encoder::new(std::io::BufWriter::new(file), width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder
        .write_header()
        .map_err(|e| alloc::format!("png header: {e}"))?;
    writer
        .write_image_data(rgba)
        .map_err(|e| alloc::format!("png data: {e}"))?;
    writer
        .finish()
        .map_err(|e| alloc::format!("png finish: {e}"))?;
    Ok(())
}
