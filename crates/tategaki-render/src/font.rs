//! Font loading, vertical shaping and em-box metrics.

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

    /// Read a font file from disk.
    ///
    /// # Errors
    ///
    /// Returns the IO error when the file cannot be read.
    #[cfg(feature = "std")]
    pub fn from_path(path: impl AsRef<std::path::Path>, index: u32) -> std::io::Result<Self> {
        Ok(Self {
            data: std::fs::read(path)?,
            index,
        })
    }

    /// `TATEGAKI_FONT=path[:index]` if set, otherwise `fc-match` for Noto
    /// Serif CJK JP. Returns `None` when no Japanese font is available.
    #[allow(clippy::literal_string_with_formatting_args)] // fc-match format string, not Rust formatting.
    #[cfg(feature = "std")]
    #[must_use]
    pub fn system_japanese() -> Option<Self> {
        if let Ok(value) = std::env::var("TATEGAKI_FONT") {
            let (path, index) = match value.rsplit_once(':') {
                Some((p, i)) => (p.to_string(), i.parse().ok()?),
                None => (value, 0),
            };
            return Self::from_path(path, index).ok();
        }
        let out = std::process::Command::new("fc-match")
            .args(["-f", "%{file}\n%{index}", "Noto Serif CJK JP"])
            .output()
            .ok()?;
        let stdout = String::from_utf8(out.stdout).ok()?;
        let mut lines = stdout.lines();
        let path = lines.next()?;
        let index = lines.next().and_then(|i| i.parse().ok()).unwrap_or(0);
        Self::from_path(path, index).ok()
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
            .map_err(|e| alloc::format!("invalid font: {e}"))?;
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
