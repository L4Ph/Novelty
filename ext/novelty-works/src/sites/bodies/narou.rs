//! Narou episode body parser (lookup scanner ported from `narou_parser`).

use crate::content::{Element, decode_entities, strip_tags};

/// The ends of the lines of the markup are none of the text.
const MARKUP: [char; 3] = ['\n', '\r', '\t'];

/// Adds a text as it stands between two tags. The space at the ends of a paragraph is the reader's
/// to set; that beside a ruby in the midst of one is the author's.
pub(super) fn push_text(elements: &mut Vec<Element>, raw: &str) {
    let text = decode_entities(raw.trim_matches(MARKUP));
    let starts = elements.last().is_none_or(|e| *e == Element::NewLine);
    let text = if starts { text.trim_start() } else { &text };
    if !text.is_empty() {
        elements.push(Element::Text(text.to_owned()));
    }
}

/// Leaves out the space at the end of a line.
pub(super) fn end_line(elements: &mut Vec<Element>) {
    if let Some(Element::Text(text)) = elements.last_mut() {
        text.truncate(text.trim_end().len());
        if text.is_empty() {
            elements.pop();
        }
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
    let ruby_raw = rest.find("</rt>").map_or(rest, |end| &rest[..end]);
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
#[must_use]
pub fn parse_narou_content(html: &str) -> Vec<Element> {
    let mut elements = Vec::new();
    let mut rest = html;
    // A line that `<br>` ended is not ended again by its paragraph.
    let mut ended = false;
    while let Some(start) = rest.find('<') {
        let before = elements.len();
        push_text(&mut elements, &rest[..start]);
        ended &= elements.len() == before;
        rest = &rest[start..];
        let tag_end = rest.find('>').map_or(rest.len(), |gt| gt + 1);
        let tag = &rest[1..];
        if tag.starts_with("ruby")
            && let Some(close) = rest.find("</ruby>").filter(|close| *close >= tag_end)
        {
            process_ruby_content(&rest[tag_end..close], &mut elements);
            rest = &rest[close + "</ruby>".len()..];
            ended = false;
            continue;
        }
        let breaks = tag.starts_with("br");
        if breaks || (tag.starts_with("/p>") && !ended) {
            end_line(&mut elements);
            elements.push(Element::NewLine);
        }
        ended = breaks;
        rest = &rest[tag_end..];
    }
    push_text(&mut elements, rest);
    end_line(&mut elements);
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
