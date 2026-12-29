//! What an author wrote is what is read: any body, written out as a site does, comes back as it was.
//! But for the space at the ends of a paragraph: the reader sets those itself.

use novelty_works::content::Element;
use novelty_works::sites::bodies::{parse_kakuyomu_content, parse_narou_content};
use proptest::prelude::*;

/// Between two ruby there may be one text, and no two of them follow each other.
fn paragraph() -> impl Strategy<Value = Vec<Element>> {
    let of = |chars: &str, n| {
        let chars: Vec<char> = chars.chars().collect();
        proptest::collection::vec(proptest::sample::select(chars), n)
            .prop_map(|chars| chars.into_iter().collect::<String>())
    };
    let marked = prop_oneof![
        3 => (of("漢字々A&<", 1..4_usize), of("かなー'>", 1..6_usize))
            .prop_map(|(base, ruby)| Element::Ruby { base, ruby }),
        1 => of("傍点", 1..4_usize)
            .prop_map(|base| Element::Kenten { base, mark: "﹅".to_owned() }),
    ];
    let text = of("あ漢、。　 &<>\"'…;#0A", 0..8_usize);
    (
        text.clone(),
        proptest::collection::vec((marked, text), 0..4),
    )
        .prop_map(|(first, rest)| {
            let text = |text: String| (!text.is_empty()).then_some(Element::Text(text));
            let rest = rest
                .into_iter()
                .flat_map(|(marked, after)| [Some(marked), text(after)]);
            std::iter::once(text(first)).chain(rest).flatten().collect()
        })
}

/// As PHP's `htmlspecialchars` has it.
fn escaped(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#039;")
}

fn written(paragraph: &[Element], kenten: fn(&str) -> String) -> String {
    paragraph
        .iter()
        .map(|element| match element {
            Element::Text(text) => escaped(text),
            Element::Ruby { base, ruby } => format!(
                "<ruby><rb>{}</rb><rp>（</rp><rt>{}</rt><rp>）</rp></ruby>",
                escaped(base),
                escaped(ruby)
            ),
            Element::Kenten { base, .. } => kenten(base),
            Element::NewLine => unreachable!(),
        })
        .collect()
}

/// Each paragraph without the space at its ends, and its line ended.
fn expected(paragraphs: &[Vec<Element>]) -> Vec<Element> {
    let mut all = Vec::new();
    for paragraph in paragraphs {
        let mut line = paragraph.clone();
        if let Some(Element::Text(text)) = line.first_mut() {
            *text = text.trim_start().to_owned();
        }
        if let Some(Element::Text(text)) = line.last_mut() {
            *text = text.trim_end().to_owned();
        }
        line.retain(|element| *element != Element::Text(String::new()));
        all.extend(line);
        all.push(Element::NewLine);
    }
    all
}

proptest! {
    #[test]
    fn a_body_of_narou_comes_back(paragraphs in proptest::collection::vec(paragraph(), 0..5)) {
        let kenten = |base: &str| {
            let dots = "﹅".repeat(base.chars().count());
            format!("<ruby><rb>{base}</rb><rp>(</rp><rt>{dots}</rt><rp>)</rp></ruby>")
        };
        let html: Vec<String> = paragraphs
            .iter()
            .enumerate()
            .map(|(i, paragraph)| {
                let inner = if paragraph.is_empty() {
                    "<br />".to_owned()
                } else {
                    written(paragraph, kenten)
                };
                format!("<p id=\"L{}\">{inner}</p>\n", i + 1)
            })
            .collect();
        let html = html.concat();
        prop_assert_eq!(parse_narou_content(&html), expected(&paragraphs), "{}", html);
    }

    #[test]
    fn a_body_of_kakuyomu_comes_back(paragraphs in proptest::collection::vec(paragraph(), 0..5)) {
        let kenten = |base: &str| {
            let spans: Vec<String> = base.chars().map(|ch| format!("<span>{ch}</span>")).collect();
            format!("<em class=\"emphasisDots\">{}</em>", spans.concat())
        };
        let html: Vec<String> = paragraphs
            .iter()
            .enumerate()
            .map(|(i, paragraph)| {
                if paragraph.is_empty() {
                    format!("<p id=\"p{}\" class=\"blank\"><br /></p>\n", i + 1)
                } else {
                    format!("<p id=\"p{}\">{}</p>\n", i + 1, written(paragraph, kenten))
                }
            })
            .collect();
        let html = html.concat();
        let page = format!("<div class=\"widget-episodeBody js-episode-body\">\n{html}</div>");
        prop_assert_eq!(parse_kakuyomu_content(&page), expected(&paragraphs), "{}", page);
    }
}
