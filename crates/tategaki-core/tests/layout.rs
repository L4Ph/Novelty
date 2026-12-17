use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{GlyphKind, LayoutParams, layout_vertical};

fn approx(a: f32, b: f32) -> bool {
    (a - b).abs() < 1e-3
}

fn assert_approx(actual: f32, expected: f32) {
    assert!(
        approx(actual, expected),
        "expected {expected}, got {actual}"
    );
}

const fn params(column_height: f32) -> LayoutParams {
    LayoutParams {
        em: 10.0,
        line_height: 1.8,
        column_height,
        columns_per_page: 4,
        ruby_scale: 0.5,
    }
}

fn columns_of(text: &str, column_height: f32) -> Vec<Vec<char>> {
    let layout = layout_vertical(&parse_inline(text), &params(column_height));
    // One column per distinct center_x within a page; tests keep one page.
    let mut cols: Vec<(f32, Vec<(f32, char)>)> = Vec::new();
    for page in &layout.pages {
        for g in page.glyphs.iter().filter(|g| g.kind == GlyphKind::Base) {
            match cols.iter_mut().find(|(x, _)| approx(*x, g.center_x)) {
                Some((_, list)) => list.push((g.top_y, g.ch)),
                None => cols.push((g.center_x, vec![(g.top_y, g.ch)])),
            }
        }
    }
    cols.into_iter()
        .map(|(_, mut list)| {
            list.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
            list.into_iter().map(|(_, c)| c).collect()
        })
        .collect()
}

#[test]
fn breaks_between_columns_at_legal_boundary() {
    // あ。 fits in 2 em; い goes to the next column.
    let cols = columns_of("あ。い", 20.0);
    assert_eq!(cols, vec![vec!['あ', '。'], vec!['い']]);
}

#[test]
fn pushes_out_rather_than_starting_a_column_with_head_prohibited_char() {
    // "あい。" with room for 2 em: あい fills column 1, 。 cannot start the
    // next column, so い is pushed out with it (追い出し).
    let cols = columns_of("あい。う", 20.0);
    assert_eq!(cols, vec![vec!['あ'], vec!['い', '。'], vec!['う']]);
}

#[test]
fn hangs_a_lone_atom_instead_of_violating_head_prohibition() {
    // "あ。" with room for 1 em: あ cannot be pushed out of an empty column,
    // so 。 hangs at the bottom of the same column.
    let cols = columns_of("あ。", 10.0);
    assert_eq!(cols, vec![vec!['あ', '。']]);
}

#[test]
fn keeps_hanging_when_the_next_atom_cannot_break_off() {
    // "あ。、い" with room for 1 em: 。 hangs, then 、 cannot start a column
    // either and cannot push 。 out, so it hangs too; い starts column 2.
    let cols = columns_of("あ。、い", 10.0);
    assert_eq!(cols, vec![vec!['あ', '。', '、'], vec!['い']]);
}

fn glyph_columns(text: &str, column_height: f32) -> Vec<f32> {
    let layout = layout_vertical(&parse_inline(text), &params(column_height));
    layout.pages[0].glyphs.iter().map(|g| g.center_x).collect()
}

#[test]
fn newline_ends_the_column_and_emits_a_blank_column() {
    // Paragraph gap: あ at 63, blank column at 45, い at 27 (pitch 18).
    let xs = glyph_columns("あ\nい", 100.0);
    assert_eq!(xs.len(), 2);
    assert_approx(xs[0], 63.0);
    assert_approx(xs[1], 27.0);
}

#[test]
fn consecutive_newlines_keep_one_blank_column_each() {
    // Two blank columns between あ and い: あ at 63, い at 9.
    let xs = glyph_columns("あ\n\nい", 100.0);
    assert_eq!(xs.len(), 2);
    assert_approx(xs[0], 63.0);
    assert_approx(xs[1], 9.0);
}

#[test]
fn opening_bracket_stays_with_the_next_character() {
    // "あ「い" with room for 2 em: boundary between 「 and い is illegal and
    // 「 is tail-prohibited, so 「 moves to the next column with い.
    let cols = columns_of("あ「い", 20.0);
    assert_eq!(cols, vec![vec!['あ'], vec!['「', 'い']]);
}

#[test]
fn columns_advance_right_to_left_and_paginate() {
    let text = "あいうえお";
    let layout = layout_vertical(&parse_inline(text), &params(10.0));
    assert_eq!(layout.pages.len(), 2);
    assert_eq!(layout.pages[0].glyphs.len(), 4);
    assert_eq!(layout.pages[1].glyphs.len(), 1);
    // Columns advance right to left within a page: pitch = 18, so centres
    // start at 63 and walk down to 9. The next page starts at the right again.
    let xs: Vec<f32> = layout.pages[0].glyphs.iter().map(|g| g.center_x).collect();
    let expected = [63.0, 45.0, 27.0, 9.0];
    assert_eq!(xs.len(), expected.len());
    for (x, e) in xs.iter().zip(expected) {
        assert_approx(*x, e);
    }
    assert_approx(layout.pages[1].glyphs[0].center_x, 63.0);
    assert_approx(layout.width, 72.0);
}

#[test]
fn spacing_between_classes_uses_lean_aki() {
    // aki(あ, 「) = 4/8 em (before an opening bracket), aki(「, い) = 0,
    // aki(い, 、) = 0, aki(、, う) = 4/8 em (after a comma).
    let layout = layout_vertical(&parse_inline("あ「い、う"), &params(100.0));
    let ys: Vec<f32> = layout.pages[0].glyphs.iter().map(|g| g.top_y).collect();
    let expected = [0.0, 15.0, 25.0, 35.0, 50.0];
    assert_eq!(ys.len(), expected.len());
    for (y, e) in ys.iter().zip(expected) {
        assert_approx(*y, e);
    }
}

#[test]
fn ruby_sits_right_of_base_span_at_half_size() {
    let layout = layout_vertical(&parse_inline("｜魔術帝《まじゅ》"), &params(200.0));
    let glyphs = &layout.pages[0].glyphs;
    let base: Vec<_> = glyphs
        .iter()
        .filter(|g| g.kind == GlyphKind::Base)
        .collect();
    let ruby: Vec<_> = glyphs
        .iter()
        .filter(|g| g.kind == GlyphKind::Ruby)
        .collect();
    assert_eq!(base.iter().map(|g| g.ch).collect::<String>(), "魔術帝");
    assert_eq!(ruby.iter().map(|g| g.ch).collect::<String>(), "まじゅ");
    assert!(
        base.iter()
            .all(|g| approx(g.size, 10.0) && approx(g.center_x, 63.0))
    );
    // Base span is 30; ruby is 3 * 5 = 15, centred: starts at 7.5.
    assert!(
        ruby.iter()
            .all(|g| approx(g.size, 5.0) && approx(g.center_x, 69.0))
    );
    assert_approx(ruby[0].top_y, 7.5);
    assert_approx(ruby[2].top_y, 17.5);
    // A ruby unit is atomic and advances the column by its base span only.
    let following = layout_vertical(&parse_inline("｜猫《ねこ》あ"), &params(200.0));
    let last = following.pages[0]
        .glyphs
        .iter()
        .rfind(|g| g.kind == GlyphKind::Base)
        .unwrap();
    assert_eq!(last.ch, 'あ');
    assert_approx(last.top_y, 10.0);
}

#[test]
fn empty_input_has_no_pages() {
    let layout = layout_vertical(&[], &params(100.0));
    assert!(layout.pages.is_empty());
}

#[test]
fn kenten_puts_a_mark_right_of_each_base_character() {
    let inlines = parse_inline("＃猫《・》");
    let layout = layout_vertical(&inlines, &params(200.0));
    let glyphs = &layout.pages[0].glyphs;
    let base: Vec<_> = glyphs
        .iter()
        .filter(|g| g.kind == GlyphKind::Base)
        .collect();
    let marks: Vec<_> = glyphs
        .iter()
        .filter(|g| g.kind == GlyphKind::Ruby)
        .collect();
    assert_eq!(base.len(), 1);
    assert_eq!(base[0].ch, '猫');
    assert_eq!(marks.len(), 1);
    assert_eq!(marks[0].ch, '・');
    assert!(approx(marks[0].center_x, 69.0));
    assert!(approx(marks[0].top_y, 2.5));
}

#[test]
fn kenten_markup_round_trips() {
    let parsed = parse_inline("＃猫《・》と｜犬《いぬ》");
    assert_eq!(
        parsed,
        vec![
            tategaki_core::inline::Inline::Kenten {
                base: "猫".into(),
                mark: "・".into()
            },
            tategaki_core::inline::Inline::Text("と".into()),
            tategaki_core::inline::Inline::Ruby {
                base: "犬".into(),
                ruby: "いぬ".into()
            }
        ]
    );
}
