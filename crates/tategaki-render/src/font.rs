//! Font loading, vertical shaping and em-box metrics.

use std::path::Path;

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
    pub fn new(data: Vec<u8>, index: u32) -> Self {
        Self { data, index }
    }

    pub fn from_path(path: impl AsRef<Path>, index: u32) -> std::io::Result<Self> {
        Ok(Self {
            data: std::fs::read(path)?,
            index,
        })
    }

    /// `TATEGAKI_FONT=path[:index]` if set, otherwise `fc-match` for Noto
    /// Serif CJK JP. Returns `None` when no Japanese font is available.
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

    pub fn data(&self) -> &[u8] {
        &self.data
    }

    pub fn index(&self) -> u32 {
        self.index
    }

    /// Em-box ascent and descent in em units, from the typographic metrics
    /// when present (with fallback to hhea). The vertical cell top is the top
    /// of this em box.
    pub fn em_metrics(&self) -> EmMetrics {
        let face = rustybuzz::ttf_parser::Face::parse(&self.data, self.index)
            .expect("font data is valid for its index");
        let upem = face.units_per_em() as f32;
        let ascent = face
            .typographic_ascender()
            .unwrap_or_else(|| face.ascender()) as f32
            / upem;
        let descent = -(face
            .typographic_descender()
            .unwrap_or_else(|| face.descender()) as f32)
            / upem;
        EmMetrics { ascent, descent }
    }

    /// Shape one character in vertical writing mode and return its glyph id.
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
