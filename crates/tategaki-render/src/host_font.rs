//! `std` host helper shared by the CLI and the GPU test (included with
//! `#[path]`, not part of the `no_std` library): load the Japanese font from
//! `TATEGAKI_FONT=path[:index]` or `fc-match "Noto Serif CJK JP"`.

#![allow(clippy::literal_string_with_formatting_args)] // fc-match format string.

use tategaki_render::font::Font;

/// Returns `None` when no Japanese font can be found.
pub fn system_japanese() -> Option<Font> {
    if let Ok(value) = std::env::var("TATEGAKI_FONT") {
        let (path, index) = match value.rsplit_once(':') {
            Some((p, i)) => (p.to_string(), i.parse().ok()?),
            None => (value, 0),
        };
        return Some(Font::new(std::fs::read(path).ok()?, index));
    }
    let out = std::process::Command::new("fc-match")
        .args(["-f", "%{file}\n%{index}", "Noto Serif CJK JP"])
        .output()
        .ok()?;
    let stdout = String::from_utf8(out.stdout).ok()?;
    let mut lines = stdout.lines();
    let path = lines.next()?;
    let index = lines.next().and_then(|i| i.parse().ok()).unwrap_or(0);
    Some(Font::new(std::fs::read(path).ok()?, index))
}
