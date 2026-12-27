//! Site HTML body parsers: narou (lookup scanner) and kakuyomu (tag scanner).

use crate::content::{Element, decode_entities, strip_tags};

fn push_text(elements: &mut Vec<Element>, text: &str) {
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

/// Parses a kakuyomu episode body HTML (a `widget-episodeBody` div or `<p>` fragment).
pub fn parse_kakuyomu_content(html: &str) -> Vec<Element> {
    let body = extract_div_by_class(html, "widget-episodeBody").unwrap_or_else(|| html.to_owned());
    let mut elements = Vec::new();
    let mut pos = 0;
    let bytes = body.as_bytes();
    while pos < bytes.len() {
        let Some(p_start) = find_tag(&body, pos, "p") else {
            break;
        };
        let tag_end = body[p_start..]
            .find('>')
            .map_or(bytes.len(), |gt| p_start + gt + 1);
        let open_tag = &body[p_start..tag_end];
        let Some(close) = body[tag_end..].find("</p>") else {
            break;
        };
        let inner = &body[tag_end..tag_end + close];
        let is_blank = open_tag.contains("blank") || strip_tags(inner).trim().is_empty();
        if is_blank {
            elements.push(Element::NewLine);
        } else {
            parse_inline_html(inner, &mut elements);
            elements.push(Element::NewLine);
        }
        pos = tag_end + close + 4;
    }
    elements
}

/// Finds `<name` (not a closing tag) at or after `from`; returns the index of `<`.
fn find_tag(html: &str, from: usize, name: &str) -> Option<usize> {
    let mut mut_pos = from;
    while let Some(rel) = html[mut_pos..].find('<') {
        let idx = mut_pos + rel;
        let rest = &html[idx + 1..];
        let is_close = rest.starts_with('/');
        let after = if is_close { &rest[1..] } else { rest };
        let matches = after.len() >= name.len()
            && after[..name.len()].eq_ignore_ascii_case(name)
            && after[name.len()..]
                .chars()
                .next()
                .is_none_or(|c| c.is_whitespace() || c == '>' || c == '/');
        if matches && !is_close {
            return Some(idx);
        }
        mut_pos = idx + 1;
    }
    None
}

/// Extracts the inner HTML of the first element with `class="...name..."`.
fn extract_div_by_class(html: &str, class_name: &str) -> Option<String> {
    let mut search_from = 0;
    loop {
        let idx = html[search_from..].find(class_name)? + search_from;
        // Find the enclosing tag start (`<div ... class=...>`).
        let tag_start = html[..idx].rfind('<')?;
        let open_name = html[tag_start + 1..]
            .split(|c: char| c.is_whitespace() || c == '>')
            .next()
            .unwrap_or("div")
            .to_owned();
        let tag_end = html[idx..].find('>').map_or(html.len(), |gt| idx + gt + 1);
        // Find matching close tag (handles nesting of the same tag).
        let close = format!("</{open_name}>");
        let mut depth = 1_i32;
        let mut cursor = tag_end;
        let inner_start = tag_end;
        while cursor < html.len() {
            let next_close = html[cursor..].find(&close).map(|i| cursor + i);
            let next_open = html[cursor..]
                .find(&format!("<{open_name}"))
                .map(|i| cursor + i);
            match (next_close, next_open) {
                (Some(c), Some(o)) if o < c => {
                    depth += 1;
                    cursor = o + open_name.len() + 1;
                }
                (Some(c), _) => {
                    depth -= 1;
                    if depth == 0 {
                        return Some(html[inner_start..c].to_owned());
                    }
                    cursor = c + close.len();
                }
                (None, _) => break,
            }
        }
        search_from = tag_end;
    }
}

fn find_attr_end(tag: &str, attr: &str) -> Option<usize> {
    tag.find(attr).map(|i| i + attr.len())
}

fn parse_inline_html(html: &str, elements: &mut Vec<Element>) {
    let mut i = 0;
    let bytes = html.as_bytes();
    let mut text = String::new();
    let flush = |text: &mut String, elements: &mut Vec<Element>| {
        if !text.is_empty() {
            let decoded = decode_entities(text);
            push_text(elements, &decoded);
            text.clear();
        }
    };
    while i < bytes.len() {
        if bytes[i] != b'<' {
            let ch = html[i..].chars().next().unwrap_or(' ');
            text.push(ch);
            i += ch.len_utf8();
            continue;
        }
        flush(&mut text, elements);
        let tag_end = html[i..].find('>').map_or(bytes.len(), |gt| i + gt + 1);
        let tag = &html[i..tag_end];
        let rest = &html[i + 1..tag_end.min(html.len())];
        if rest.starts_with('/') {
            i = tag_end;
            continue;
        }
        let name: String = rest
            .chars()
            .take_while(|c| !c.is_whitespace() && *c != '>')
            .collect::<String>()
            .to_ascii_lowercase();
        match name.as_str() {
            "ruby" => {
                let Some(close) = html[tag_end..].find("</ruby>") else {
                    i = tag_end;
                    continue;
                };
                let inner = &html[tag_end..tag_end + close];
                let rb = element_inner(inner, "rb").map(|s| strip_tags(&s).trim().to_owned());
                let rt = element_inner(inner, "rt").map(|s| strip_tags(&s).trim().to_owned());
                let base = match rb {
                    Some(rb) if !rb.is_empty() => rb,
                    _ => text_before_rt(inner),
                };
                match (base.is_empty(), rt) {
                    (false, Some(rt)) => elements.push(Element::Ruby { base, ruby: rt }),
                    (false, None) => push_text(elements, &base),
                    (true, Some(rt)) => elements.push(Element::Ruby {
                        base: String::new(),
                        ruby: rt,
                    }),
                    (true, None) => {}
                }
                i = tag_end + close + 7;
            }
            "em" => {
                let Some(close) = html[tag_end..].find("</em>") else {
                    i = tag_end;
                    continue;
                };
                let inner = &html[tag_end..tag_end + close];
                if find_attr_end(tag, "emphasisDots").is_some() {
                    let base = strip_tags(inner).trim().to_owned();
                    if !base.is_empty() {
                        elements.push(Element::Kenten {
                            base,
                            mark: "﹅".to_owned(),
                        });
                    }
                } else {
                    parse_inline_html(inner, elements);
                }
                i = tag_end + close + 5;
            }
            "br" => {
                elements.push(Element::NewLine);
                i = tag_end;
            }
            _ => {
                i = tag_end;
            }
        }
    }
    flush(&mut text, elements);
}

fn element_inner(html: &str, name: &str) -> Option<String> {
    let open_pat = format!("<{name}>");
    let close_pat = format!("</{name}>");
    let start = html.find(&open_pat)? + open_pat.len();
    let end = html[start..].find(&close_pat)? + start;
    Some(html[start..end].to_owned())
}

fn text_before_rt(ruby: &str) -> String {
    let mut out = String::new();
    let mut i = 0;
    let bytes = ruby.as_bytes();
    while i < bytes.len() {
        if bytes[i] == b'<' {
            let rest = &ruby[i..];
            if rest.starts_with("<rt") {
                break;
            }
            if rest.starts_with("<rp")
                && let Some(end) = rest.find("</rp>")
            {
                i += end + 5;
                continue;
            }
            match rest.find('>') {
                Some(gt) => i += gt + 1,
                None => break,
            }
        } else {
            let ch = ruby[i..].chars().next().unwrap_or(' ');
            out.push(ch);
            i += ch.len_utf8();
        }
    }
    let decoded = decode_entities(&out);
    decoded.trim().to_owned()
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

    #[test]
    fn kakuyomu_parses_paragraphs_ruby_and_kenten() {
        let html = "<div class=\"widget-episodeBody\"><p>　炎の海。</p><p class=\"blank\"></p><p><ruby><rb>熾天使</rb><rp>（</rp><rt>セラフ</rt><rp>）</rp></ruby>の名。</p><p><em class=\"emphasisDots\"><span>猫</span></em>だ。</p></div>";
        let elements = parse_kakuyomu_content(html);
        assert_eq!(
            elements,
            vec![
                Element::Text("炎の海。".into()),
                Element::NewLine,
                Element::NewLine,
                Element::Ruby {
                    base: "熾天使".into(),
                    ruby: "セラフ".into()
                },
                Element::Text("の名。".into()),
                Element::NewLine,
                Element::Kenten {
                    base: "猫".into(),
                    mark: "﹅".into()
                },
                Element::Text("だ。".into()),
                Element::NewLine,
            ]
        );
    }
}
