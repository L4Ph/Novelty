use tategaki_core::{
    layout_vertical, DrawCommand, GlyphKind, Inline, LayoutConfig,
};

fn config(chars_capacity_hint: f32) -> LayoutConfig {
    LayoutConfig {
        page_width: 180.0,
        page_height: 24.0 * chars_capacity_hint + 48.0,
        margin: 24.0,
        font_size: 24.0,
        column_gap: 12.0,
    }
}

fn body_glyphs(commands: &[DrawCommand]) -> Vec<(char, f32, f32, f32)> {
    commands
        .iter()
        .filter_map(|command| match command {
            DrawCommand::Glyph {
                ch,
                x,
                y,
                size,
                kind: GlyphKind::Body,
                ..
            } => Some((
                ch.chars().next().expect("single char"),
                *x,
                *y,
                *size,
            )),
            _ => None,
        })
        .collect()
}

#[test]
fn columns_run_right_to_left_and_pages_break() {
    let layout = layout_vertical(
        &[Inline::Text("あいうえおかきくけこ".to_string())],
        &config(2.0),
    );
    assert!(layout.pages.len() >= 2);

    let first = &layout.pages[0];
    assert!(first.columns.len() >= 2);
    assert!(first.columns[0].placed[0].x > first.columns[1].placed[0].x);

    for page in &layout.pages {
        for column in &page.columns {
            for placed in &column.placed {
                assert!(placed.y >= 23.0);
                assert!(placed.y <= page_height(&layout.config));
            }
        }
    }
}

fn page_height(config: &LayoutConfig) -> f32 {
    config.page_height
}

#[test]
fn first_command_is_page_background_rect() {
    let layout = layout_vertical(&[Inline::Text("あい".to_string())], &config(3.0));
    let commands = &layout.pages[0].commands;
    assert!(matches!(commands[0], DrawCommand::Rect { .. }));
}

#[test]
fn aki_is_applied_between_adjacent_classes() {
    let layout = layout_vertical(&[Inline::Text("あ「い".to_string())], &config(5.0));
    let glyphs = body_glyphs(&layout.pages[0].commands);
    let a = glyphs.iter().find(|g| g.0 == 'あ').unwrap();
    let open = glyphs.iter().find(|g| g.0 == '「').unwrap();
    let i = glyphs.iter().find(|g| g.0 == 'い').unwrap();
    assert!((open.2 - a.2 - 36.0).abs() < 0.01);
    assert!((i.2 - open.2 - 24.0).abs() < 0.01);
}

#[test]
fn head_prohibited_character_is_pulled_into_previous_column() {
    let layout = layout_vertical(&[Inline::Text("あいう。え".to_string())], &config(3.0));
    let first_column = &layout.pages[0].columns[0];
    let chars: Vec<char> = first_column.placed.iter().map(|p| p.ch).collect();
    assert_eq!(chars, vec!['あ', 'い', 'う', '。']);
    let second = &layout.pages[0].columns[1];
    assert_eq!(second.placed[0].ch, 'え');
}

#[test]
fn tail_prohibited_character_moves_to_next_column() {
    let layout = layout_vertical(&[Inline::Text("あ「い".to_string())], &config(2.0));
    let first_column = &layout.pages[0].columns[0];
    let chars: Vec<char> = first_column.placed.iter().map(|p| p.ch).collect();
    assert_eq!(chars, vec!['あ']);
    let second = &layout.pages[0].columns[1];
    assert_eq!(second.placed[0].ch, '「');
}

#[test]
fn ruby_is_placed_to_the_right_at_half_size() {
    let layout = layout_vertical(
        &[Inline::Ruby {
            base: "猫".to_string(),
            ruby: "ねこ".to_string(),
        }],
        &config(4.0),
    );
    let commands = &layout.pages[0].commands;
    let body = commands
        .iter()
        .find_map(|c| match c {
            DrawCommand::Glyph {
                ch,
                x,
                y,
                size,
                kind: GlyphKind::Body,
                ..
            } if ch == "猫" => Some((*x, *y, *size)),
            _ => None,
        })
        .expect("body glyph");
    let rubies: Vec<(char, f32, f32, f32)> = commands
        .iter()
        .filter_map(|c| match c {
            DrawCommand::Glyph {
                ch,
                x,
                y,
                size,
                kind: GlyphKind::Ruby,
                ..
            } => Some((ch.chars().next()?, *x, *y, *size)),
            _ => None,
        })
        .collect();
    assert_eq!(rubies.len(), 2);
    for (_, x, _, size) in &rubies {
        assert!(*x > body.0);
        assert!((*size - 12.0).abs() < 0.01);
    }
    assert!(rubies[1].2 > rubies[0].2);
}

#[test]
fn forbidden_split_is_backtracked() {
    let layout = layout_vertical(&[Inline::Text("あ……い".to_string())], &config(2.0));
    let columns: Vec<Vec<char>> = layout.pages[0]
        .columns
        .iter()
        .map(|c| c.placed.iter().map(|p| p.ch).collect())
        .collect();
    // Cl08-Cl08 (……) cannot be split across columns.
    assert_eq!(columns[0], vec!['あ']);
    assert!(columns.iter().any(|c| c.windows(2).any(|w| w == ['…', '…'])));
}

#[test]
fn empty_base_ruby_keeps_reading() {
    let layout = layout_vertical(
        &[Inline::Ruby {
            base: String::new(),
            ruby: "x".to_string(),
        }],
        &config(3.0),
    );
    let has_ruby = layout.pages[0].commands.iter().any(|c| {
        matches!(
            c,
            DrawCommand::Glyph {
                ch,
                kind: GlyphKind::Ruby,
                ..
            } if ch == "x"
        )
    });
    assert!(has_ruby);
}

#[test]
fn long_ruby_is_clamped_inside_em_cell() {
    let layout = layout_vertical(
        &[Inline::Ruby {
            base: "漢".to_string(),
            ruby: "かんじ".to_string(),
        }],
        &config(3.0),
    );
    let body_y = layout.pages[0].columns[0].placed[0].y;
    for command in &layout.pages[0].commands {
        if let DrawCommand::Glyph {
            ch,
            y,
            size,
            kind: GlyphKind::Ruby,
            ..
        } = command
        {
            if ch == "じ" {
                assert!(*y + *size <= body_y + 24.0 + 0.01);
                assert!(*size <= 24.0);
            }
        }
    }
}

#[test]
fn next_page_starts_with_background_rect() {
    let layout = layout_vertical(&[Inline::Text("あいうえおかきくけこ".to_string())], &config(2.0));
    assert_eq!(layout.pages[1].index, 1);
    assert!(matches!(layout.pages[1].commands[0], DrawCommand::Rect { .. }));
}

#[test]
fn layout_is_deterministic() {
    let elements = vec![
        Inline::Text("吾輩は".to_string()),
        Inline::Ruby {
            base: "猫".to_string(),
            ruby: "ねこ".to_string(),
        },
        Inline::Text("である。".to_string()),
    ];
    let first = layout_vertical(&elements, &config(4.0));
    let second = layout_vertical(&elements, &config(4.0));
    assert_eq!(first, second);
}
