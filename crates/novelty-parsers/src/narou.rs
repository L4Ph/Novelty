//! Narou episode body parser (lookup scanner ported from narou_parser).

use novelty_content::{Element, decode_entities, strip_tags};

pub(super) fn push_text(elements: &mut Vec<Element>, text: &str) {
    let trimmed = text.trim();
    if !trimmed.is_empty() {
        elements.push(Element::Text(trimmed.to_owned()));
    }
}

const KENTEN_CHARS: &[char] = &['・', '･', '•', '﹅', '﹆', '●', '○', '▲', '△'];

fn kenten_mark(base: &str, ruby: &str) -> Option<char> {
    let base_count = base.chars().count();
    let ruby_chars: Vec<char> = ruby.chars().collect();
    if base_count == 0 || ruby_chars.is_empty() || base_count != ruby_chars.len() {
        return None;
    }
    if ruby_chars.iter().all(|c| KENTEN_CHARS.contains(c)) {
        ruby_chars.first().copied()
    } else {
        None
    }
}

fn clean_ruby_base(raw: &str) -> String {
    if !raw.contains('<') {
        return raw.trim().to_owned();
    }
    let mut out = String::new();
    let mut i = 0;
    let bytes = raw.as_bytes();
    while i < bytes.len() {
        if bytes[i] == b'<' {
            if raw[i..].starts_with("<rp")
                && let Some(end) = raw[i..].find("</rp>")
            {
                i += end + 5;
                continue;
            }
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
    out.trim().to_owned()
}

fn process_ruby_content(inner: &str, elements: &mut Vec<Element>) {
    let Some(rt_start) = inner.find("<rt>") else {
        let text = decode_entities(&clean_ruby_base(inner));
        if !text.is_empty() {
            elements.push(Element::Text(text));
        }
        return;
    };
    let base_part = &inner[..rt_start];
    let rest = &inner[rt_start + 4..];
    let ruby_raw = match rest.find("</rt>") {
        Some(end) => &rest[..end],
        None => rest,
    };
    let base = decode_entities(&clean_ruby_base(base_part));
    let ruby = decode_entities(&strip_tags(ruby_raw));
    if let Some(mark) = kenten_mark(&base, &ruby) {
        elements.push(Element::Kenten {
            base,
            mark: mark.to_string(),
        });
    } else {
        elements.push(Element::Ruby { base, ruby });
    }
}

/// Parses a narou episode body HTML into content elements.
pub fn parse_narou_content(html: &str) -> Vec<Element> {
    let mut elements = Vec::new();
    let bytes = html.as_bytes();
    let mut i = 0;
    let mut sb = String::new();
    let flush = |sb: &mut String, elements: &mut Vec<Element>| {
        if !sb.is_empty() {
            let text = sb.trim();
            if !text.is_empty() {
                elements.push(Element::Text(text.to_owned()));
            }
            sb.clear();
        }
    };
    while i < bytes.len() {
        match bytes[i] {
            b'<' => {
                flush(&mut sb, &mut elements);
                if i + 1 >= bytes.len() {
                    i += 1;
                    continue;
                }
                let rest = &html[i + 1..];
                if rest.starts_with("ruby")
                    && let Some(ruby_end) = html[i..].find("</ruby>")
                {
                    let abs_end = i + ruby_end;
                    let content_start = html[i..].find('>').map_or(abs_end, |gt| i + gt + 1);
                    if content_start <= abs_end {
                        process_ruby_content(&html[content_start..abs_end], &mut elements);
                    }
                    i = abs_end + 7;
                    continue;
                }
                if rest.starts_with("br") {
                    elements.push(Element::NewLine);
                    i = html[i..].find('>').map_or(bytes.len(), |gt| i + gt + 1);
                    continue;
                }
                if rest.starts_with("/p>") {
                    if elements.last().is_some_and(|e| *e != Element::NewLine) {
                        elements.push(Element::NewLine);
                    }
                    i += 4;
                    continue;
                }
                i = html[i..].find('>').map_or(bytes.len(), |gt| i + gt + 1);
            }
            b'&' => {
                let rest = &html[i..];
                if rest.starts_with("&lt;") {
                    sb.push('<');
                    i += 4;
                } else if rest.starts_with("&gt;") {
                    sb.push('>');
                    i += 4;
                } else if rest.starts_with("&amp;") {
                    sb.push('&');
                    i += 5;
                } else if rest.starts_with("&quot;") {
                    sb.push('"');
                    i += 6;
                } else if rest.starts_with("&nbsp;") {
                    sb.push(' ');
                    i += 6;
                } else {
                    sb.push('&');
                    i += 1;
                }
            }
            _ => {
                let ch = html[i..].chars().next().unwrap_or(' ');
                sb.push(ch);
                i += ch.len_utf8();
            }
        }
    }
    flush(&mut sb, &mut elements);
    elements
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn narou_parses_ruby_and_breaks() {
        let html = "<p>これはテストです。<ruby><rb>山田</rb><rt>やまだ</rt></ruby>太郎。<br>改行も入ります。</p>";
        let elements = parse_narou_content(html);
        assert_eq!(
            elements,
            vec![
                Element::Text("これはテストです。".into()),
                Element::Ruby {
                    base: "山田".into(),
                    ruby: "やまだ".into()
                },
                Element::Text("太郎。".into()),
                Element::NewLine,
                Element::Text("改行も入ります。".into()),
                Element::NewLine,
            ]
        );
    }

    #[test]
    fn narou_detects_kenten_dots() {
        let html = "<p><ruby><rb>猫</rb><rt>・</rt></ruby></p>";
        assert_eq!(
            parse_narou_content(html),
            vec![
                Element::Kenten {
                    base: "猫".into(),
                    mark: "・".into()
                },
                Element::NewLine
            ]
        );
    }
}
