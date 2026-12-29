//! Hybrid JSON persistence (`ADR-0002`).

use serde_json::{Value, json};

use super::Element;

struct Span {
    kenten: bool,
    off: usize,
    base: String,
    ruby: String,
    mark: String,
}

#[must_use]
pub fn to_hybrid(elements: &[Element]) -> String {
    let mut reading = String::new();
    let mut rb = Vec::new();
    let mut off = 0_usize; // UTF-16 code units, matching the Dart writer
    for e in elements {
        match e {
            Element::Text(text) => {
                reading.push_str(text);
                off += text.encode_utf16().count();
            }
            Element::Ruby { base, ruby } => {
                rb.push(json!({"type": "ruby", "off": off, "base": base, "ruby": ruby}));
                reading.push_str(base);
                off += base.encode_utf16().count();
            }
            Element::Kenten { base, mark } => {
                rb.push(json!({"type": "kenten", "off": off, "base": base, "mark": mark}));
                reading.push_str(base);
                off += base.encode_utf16().count();
            }
            Element::NewLine => {
                reading.push('\n');
                off += 1;
            }
        }
    }
    json!({"txt": reading, "rb": rb}).to_string()
}

/// Restores elements from Hybrid JSON or the legacy verbose array.
/// # Errors
/// Returns an error message when the operation fails.
#[allow(clippy::too_many_lines)]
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

    let mut spans: Vec<Span> = Vec::new();
    for item in rb {
        let off = usize::try_from(item.get("off").and_then(Value::as_u64).unwrap_or(0))
            .unwrap_or(usize::MAX);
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hybrid_roundtrips_ruby_kenten_and_newline() {
        let elements = vec![
            Element::Text("吾輩は".into()),
            Element::Ruby {
                base: "猫".into(),
                ruby: "ねこ".into(),
            },
            Element::Text("である。".into()),
            Element::NewLine,
            Element::Kenten {
                base: "猫".into(),
                mark: "﹅".into(),
            },
        ];
        let hybrid = to_hybrid(&elements);
        assert_eq!(from_hybrid(&hybrid).unwrap(), elements);
        assert!(hybrid.contains("\"off\":3"));
    }
}
