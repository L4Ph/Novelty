//! License texts as the app shows them.

/// Joins the lines a terminal needed broken, for a screen that breaks its own. List items,
/// copyright lines and links keep their lines, and blank lines still part the paragraphs.
pub fn reflow(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut gap = false;
    for line in text.lines().map(str::trim) {
        if line.is_empty() {
            gap = true;
            continue;
        }
        if !out.is_empty() {
            out.push_str(match (gap, starts_line(line)) {
                (true, _) => "\n\n",
                (false, true) => "\n",
                (false, false) => " ",
            });
        }
        out.push_str(line);
        gap = false;
    }
    out
}

fn starts_line(line: &str) -> bool {
    // A notice is "Copyright (c) A"; "copyright notice" and "COPYRIGHT HOLDERS" are in sentences.
    ["Copyright", "©", "http://", "https://", "-", "*", "•", "="]
        .iter()
        .any(|start| line.starts_with(start))
        || is_numbered(&line.to_lowercase())
}

/// `1. `, `(a) ` or `iv) `.
fn is_numbered(line: &str) -> bool {
    let Some((number, rest)) = line.trim_start_matches('(').split_once(['.', ')']) else {
        return false;
    };
    let all = |of: fn(char) -> bool| !number.is_empty() && number.chars().all(of);
    rest.starts_with(' ')
        && (all(|c| c.is_ascii_digit())
            || all(|c| "ivx".contains(c))
            || (number.len() == 1 && all(|c| c.is_ascii_lowercase())))
}

pub fn json_string(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    out.push('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            // No license text means anything by another control character.
            c if c < ' ' => out.push(' '),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lines_are_joined_but_not_lists_and_notices() {
        assert_eq!(
            reflow(
                "  MIT License\r\n\r\nCopyright (c) A\nCopyright (c) B\n\n\nPermission is\n   granted. The\ncopyright notice. In\nany case:\n 1. keep\n    this\n (b) and this\n"
            ),
            "MIT License\n\nCopyright (c) A\nCopyright (c) B\n\nPermission is granted. The copyright notice. In any case:\n1. keep this\n(b) and this"
        );
    }

    #[test]
    fn a_json_string_escapes_what_it_must() {
        assert_eq!(json_string("a \"b\"\\\n\t源"), "\"a \\\"b\\\"\\\\\\n 源\"");
    }
}
