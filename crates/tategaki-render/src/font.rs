//! Font data, vertical shaping and em-box metrics.

use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

pub struct Font {
    data: Vec<u8>,
    index: u32,
}

/// Em-box metrics in em units.
#[derive(Debug, Clone, Copy)]
pub struct EmMetrics {
    pub ascent: f32,
    pub descent: f32,
}

impl Font {
    #[must_use]
    pub const fn new(data: Vec<u8>, index: u32) -> Self {
        Self { data, index }
    }

    #[must_use]
    pub fn data(&self) -> &[u8] {
        &self.data
    }

    #[must_use]
    pub const fn index(&self) -> u32 {
        self.index
    }

    /// Em-box ascent and descent in em units, from the typographic metrics
    /// when present (with fallback to hhea). The vertical cell top is the top
    /// of this em box.
    ///
    /// # Errors
    ///
    /// Returns an error when the data is not a font at `index`.
    pub fn em_metrics(&self) -> Result<EmMetrics, String> {
        let face = rustybuzz::ttf_parser::Face::parse(&self.data, self.index)
            .map_err(|e| format!("invalid font: {e}"))?;
        let upem = f32::from(face.units_per_em());
        let ascent = f32::from(
            face.typographic_ascender()
                .unwrap_or_else(|| face.ascender()),
        ) / upem;
        let descent = -f32::from(
            face.typographic_descender()
                .unwrap_or_else(|| face.descender()),
        ) / upem;
        Ok(EmMetrics { ascent, descent })
    }

    /// Shape one character in vertical writing mode and return its glyph id.
    #[must_use]
    pub fn shape_vertical(&self, ch: char) -> Option<u32> {
        let face = rustybuzz::Face::from_slice(&self.data, self.index)?;
        let mut buffer = rustybuzz::UnicodeBuffer::new();
        let mut chars = [0u8; 4];
        buffer.push_str(ch.encode_utf8(&mut chars));
        buffer.set_direction(rustybuzz::Direction::TopToBottom);
        let features = [rustybuzz::Feature::new(
            rustybuzz::ttf_parser::Tag::from_bytes(b"vert"),
            1,
            ..,
        )];
        let output = rustybuzz::shape(&face, &features, buffer);
        output.glyph_infos().first().map(|info| info.glyph_id)
    }
}
