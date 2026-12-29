//! Tokenizer: digits/letters runs (TCY / rotated), ruby markup and glyph mapping.

use crate::tategaki::glyph::glyph_map;
use crate::tategaki::orientation::is_rotated;
use novelty_works::content::Element;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Token {
    Char(char),
    Tcy(String),
    Rotated(String),
    Ruby {
        base: Vec<char>,
        ruby: Vec<char>,
    },
    /// One character: emphasis over many may be broken between any two.
    Kenten {
        base: char,
        mark: char,
    },
    NewLine,
}

/// Parses plain text with the Flutter app's tategaki parser rules.
pub fn parse_text(text: &str) -> Vec<Token> {
    let chars: Vec<char> = text.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let ch = chars[i];
        if ch == '\n' {
            out.push(Token::NewLine);
            i += 1;
            continue;
        }
        if ch == '｜'
            && let Some((base, ruby, next)) = try_ruby_markup(&chars, i)
        {
            out.push(Token::Ruby { base, ruby });
            i = next;
            continue;
        }
        if ch.is_ascii_digit() {
            let start = i;
            i += 1;
            let mut has_separator = false;
            while i < chars.len() {
                let c = chars[i];
                if c.is_ascii_digit() {
                    i += 1;
                    continue;
                }
                if (c == '.' || c == ',') && i + 1 < chars.len() && chars[i + 1].is_ascii_digit() {
                    has_separator = true;
                    i += 2;
                    continue;
                }
                break;
            }
            let token: String = chars[start..i].iter().collect();
            let digit_count = token.chars().filter(char::is_ascii_digit).count();
            if !has_separator && digit_count == 1 {
                out.push(Token::Char(ch));
            } else if !has_separator && digit_count == 2 {
                out.push(Token::Tcy(token));
            } else {
                out.push(Token::Rotated(token));
            }
            continue;
        }
        if ch.is_ascii_alphabetic() {
            let start = i;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            let run: String = chars[start..i].iter().collect();
            if run.chars().count() == 1 {
                out.push(Token::Char(ch));
            } else {
                out.push(Token::Rotated(run));
            }
            continue;
        }
        let mapped = glyph_map(ch);
        if mapped != ch {
            out.push(Token::Char(mapped));
        } else if is_rotated(ch as u32) {
            out.push(Token::Rotated(ch.to_string()));
        } else {
            out.push(Token::Char(ch));
        }
        i += 1;
    }
    out
}

pub(crate) fn try_ruby_markup(
    chars: &[char],
    start: usize,
) -> Option<(Vec<char>, Vec<char>, usize)> {
    let mut open = None;
    for (idx, &c) in chars.iter().enumerate().skip(start + 1) {
        if c == '《' {
            open = Some(idx);
            break;
        }
    }
    let open = open?;
    if open == start + 1 {
        return None;
    }
    let mut close = None;
    for (idx, &c) in chars.iter().enumerate().skip(open + 1) {
        if c == '》' {
            close = Some(idx);
            break;
        }
    }
    let close = close?;
    if close == open + 1 {
        return None;
    }
    Some((
        chars[start + 1..open].to_vec(),
        chars[open + 1..close].to_vec(),
        close + 1,
    ))
}

/// Converts content elements into tategaki tokens (the Flutter `TategakiConverter`).
#[must_use]
pub fn tokens_from_elements(elements: &[Element], ruby_enabled: bool) -> Vec<Token> {
    let mut out = Vec::new();
    for element in elements {
        match element {
            Element::Text(text) => out.extend(parse_text(text)),
            Element::Ruby { base, ruby } => {
                if ruby_enabled {
                    out.push(Token::Ruby {
                        base: base.chars().collect(),
                        ruby: ruby.chars().collect(),
                    });
                } else {
                    out.extend(parse_text(base));
                }
            }
            Element::Kenten { base, mark } => {
                let mark = mark.chars().next().unwrap_or('・');
                out.extend(base.chars().map(|base| Token::Kenten { base, mark }));
            }
            Element::NewLine => out.push(Token::NewLine),
        }
    }
    out
}
