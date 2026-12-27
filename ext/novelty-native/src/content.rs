//! Episode content model and Hybrid JSON persistence (`ADR-0002`).

use serde_json::{Value, json};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Element {
    Text(String),
    Ruby { base: String, ruby: String },
    Kenten { base: String, mark: String },
    NewLine,
}

pub fn decode_entities(text: &str) -> String {
    if !text.contains('&') {
        return text.to_owned();
    }
    text.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&amp;", "&")
        .replace("&nbsp;", " ")
        .replace("&quot;", "\"")
}

pub fn strip_tags(raw: &str) -> String {
    if !raw.contains('<') {
        return raw.to_owned();
    }
    let mut out = String::new();
    let mut i = 0;
    let bytes = raw.as_bytes();
    while i < bytes.len() {
        if bytes[i] == b'<' {
            match raw[i..].find('>') {
                Some(gt) => i += gt + 1,
                None => break,
            }
        } else {
            let ch = raw[i..].chars().next().unwrap_or(' ');
            out.push(ch);
            i += ch.len_utf8();
        }
    }
    out
}

pub fn to_hybrid(elements: &[Element]) -> String {
    let mut txt = String::new();
    let mut rb = Vec::new();
    let mut off = 0_usize; // UTF-16 code units, matching the Dart writer
    for e in elements {
        match e {
            Element::Text(text) => {
                txt.push_str(text);
                off += text.encode_utf16().count();
            }
            Element::Ruby { base, ruby } => {
                rb.push(json!({"type": "ruby", "off": off, "base": base, "ruby": ruby}));
                txt.push_str(base);
                off += base.encode_utf16().count();
            }
            Element::Kenten { base, mark } => {
                rb.push(json!({"type": "kenten", "off": off, "base": base, "mark": mark}));
                txt.push_str(base);
                off += base.encode_utf16().count();
            }
            Element::NewLine => {
                txt.push('\n');
                off += 1;
            }
        }
    }
    json!({"txt": txt, "rb": rb}).to_string()
}

/// Restores elements from Hybrid JSON or the legacy verbose array.
pub fn from_hybrid(input: &str) -> Result<Vec<Element>, String> {
    if input.is_empty() {
        return Ok(Vec::new());
    }
    let value: Value = serde_json::from_str(input).map_err(|e| e.to_string())?;
    if let Value::Array(items) = &value {
        let mut out = Vec::new();
        for item in items {
            let kind = item
                .get("runtimeType")
                .and_then(Value::as_str)
                .unwrap_or("");
            match kind {
                "plainText" => out.push(Element::Text(
                    item.get("text")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_owned(),
                )),
                "rubyText" => out.push(Element::Ruby {
                    base: item
                        .get("base")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_owned(),
                    ruby: item
                        .get("ruby")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_owned(),
                }),
                "kenten" => out.push(Element::Kenten {
                    base: item
                        .get("base")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_owned(),
                    mark: item
                        .get("mark")
                        .and_then(Value::as_str)
                        .unwrap_or("﹅")
                        .to_owned(),
                }),
                "newLine" => out.push(Element::NewLine),
                other => return Err(format!("Unknown runtimeType: {other}")),
            }
        }
        return Ok(out);
    }
    let txt = value
        .get("txt")
        .and_then(Value::as_str)
        .ok_or_else(|| "Hybrid JSON has no txt".to_owned())?;
    let rb = value
        .get("rb")
        .and_then(Value::as_array)
        .ok_or_else(|| "Hybrid JSON has no rb".to_owned())?;

    struct Span {
        kenten: bool,
        off: usize,
        base: String,
        ruby: String,
        mark: String,
    }
    let mut spans: Vec<Span> = Vec::new();
    for item in rb {
        let off = item.get("off").and_then(Value::as_u64).unwrap_or(0) as usize;
        spans.push(Span {
            kenten: item.get("type").and_then(Value::as_str) == Some("kenten"),
            off,
            base: item
                .get("base")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_owned(),
            ruby: item
                .get("ruby")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_owned(),
            mark: item
                .get("mark")
                .and_then(Value::as_str)
                .unwrap_or("﹅")
                .to_owned(),
        });
    }
    spans.sort_by_key(|s| s.off);

    // Walk txt by char, tracking UTF-16 offsets.
    let mut chars: Vec<(usize, char)> = Vec::new();
    let mut off = 0;
    for ch in txt.chars() {
        chars.push((off, ch));
        off += ch.len_utf16();
    }
    let mut out = Vec::new();
    let mut plain = String::new();
    let mut idx = 0;
    let mut span_idx = 0;
    while idx < chars.len() {
        let (cur_off, ch) = chars[idx];
        if span_idx < spans.len() && cur_off == spans[span_idx].off {
            if !plain.is_empty() {
                out.push(Element::Text(core::mem::take(&mut plain)));
            }
            let span = &spans[span_idx];
            let end = span.off + span.base.encode_utf16().count();
            // consume base chars
            while idx < chars.len() && chars[idx].0 < end {
                idx += 1;
            }
            if span.kenten {
                out.push(Element::Kenten {
                    base: span.base.clone(),
                    mark: span.mark.clone(),
                });
            } else {
                out.push(Element::Ruby {
                    base: span.base.clone(),
                    ruby: span.ruby.clone(),
                });
            }
            span_idx += 1;
            continue;
        }
        if ch == '\n' {
            if !plain.is_empty() {
                out.push(Element::Text(core::mem::take(&mut plain)));
            }
            out.push(Element::NewLine);
        } else {
            plain.push(ch);
        }
        idx += 1;
    }
    if !plain.is_empty() {
        out.push(Element::Text(plain));
    }
    Ok(out)
}

/// Converts elements to the markup understood by `tategaki_core::inline`.
pub fn to_markup(elements: &[Element], ruby_enabled: bool) -> String {
    let mut out = String::new();
    for e in elements {
        match e {
            Element::Text(text) => out.push_str(text),
            Element::Ruby { base, ruby } => {
                if ruby_enabled {
                    out.push('｜');
                    out.push_str(base);
                    out.push('《');
                    out.push_str(ruby);
                    out.push('》');
                } else {
                    out.push_str(base);
                }
            }
            Element::Kenten { base, mark } => {
                out.push('＃');
                out.push_str(base);
                out.push('《');
                out.push_str(mark);
                out.push('》');
            }
            Element::NewLine => out.push('\n'),
        }
    }
    out
}
