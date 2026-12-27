//! Episode content model, HTML entity decoding and markup conversion.

pub mod hybrid;

pub use hybrid::{from_hybrid, to_hybrid};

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
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(idx) = rest.find('&') {
        out.push_str(&rest[..idx]);
        let after = &rest[idx + 1..];
        let Some(semi) = after.find(';') else {
            out.push('&');
            rest = after;
            continue;
        };
        let entity = &after[..semi];
        let decoded = match entity {
            "lt" => Some('<'),
            "gt" => Some('>'),
            "amp" => Some('&'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            "nbsp" => Some(' '),
            _ => {
                let code = if let Some(hex) = entity
                    .strip_prefix("#x")
                    .or_else(|| entity.strip_prefix("#X"))
                {
                    u32::from_str_radix(hex, 16).ok()
                } else if let Some(dec) = entity.strip_prefix('#') {
                    dec.parse::<u32>().ok()
                } else {
                    None
                };
                code.and_then(char::from_u32)
            }
        };
        if let Some(ch) = decoded {
            out.push(ch);
            rest = &after[semi + 1..];
        } else {
            out.push('&');
            rest = after;
        }
    }
    out.push_str(rest);
    out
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_named_and_numeric_entities() {
        assert_eq!(
            decode_entities("I am &quot;Goblin&quot; &#039;s &amp; &lt;x&gt;"),
            "I am \"Goblin\" 's & <x>"
        );
    }

    #[test]
    fn markup_uses_tategaki_syntax() {
        let elements = vec![
            Element::Ruby {
                base: "吾輩".into(),
                ruby: "わがはい".into(),
            },
            Element::Kenten {
                base: "猫".into(),
                mark: "﹅".into(),
            },
        ];
        assert_eq!(to_markup(&elements, true), "｜吾輩《わがはい》＃猫《﹅》");
        assert_eq!(to_markup(&elements, false), "吾輩＃猫《﹅》");
    }
}
