//! The text of an episode, drawn.

use std::f32::consts::FRAC_PI_2;

use novelty_works::types::Source;
use novelty_works::works::at_hand;
use nsh_core::canvas::{CanvasTextAlign, CanvasTextBaseline};
use nsh_core::prelude::*;

use crate::TextSetting;
use crate::tategaki::layout::{Layout, Op, set_once};

/// The space around the text.
const MARGIN: f32 = 16.0;
/// How many screens of an episode a canvas has: all of it is too much to draw.
const SCREENS: u8 = 4;

#[derive(Clone, PartialEq, Props)]
pub struct EpisodeTextProps {
    /// The site of the work.
    pub source: Prop<Source>,
    /// Its id there.
    pub work_id: Prop<String>,
    /// The number of the episode.
    pub episode: Prop<i32>,
    /// How it is set; the canvas is four of its screens long.
    pub setting: Prop<TextSetting>,
    /// How far into the episode the canvas starts.
    pub start: Prop<f32>,
    /// How long a screen is, along the way the text is read.
    pub screen: Prop<f32>,
    /// The family of the letters.
    pub font: Prop<SharedString>,
    /// Their color, as `#rrggbb`.
    pub color: Prop<SharedString>,
}

/// Draws the text of an open episode from `start` on.
#[component]
pub fn EpisodeText(props: EpisodeTextProps) -> impl IntoElement {
    canvas(move || {
        let color: Rgba = props.color.with(|text| text.parse().unwrap_or_default());
        let paper = Painter::new()
            .fill_color(color)
            .text_align(CanvasTextAlign::Left)
            .text_baseline(CanvasTextBaseline::Top);
        let key = (props.source.get(), props.work_id.get());
        let Some(text) = at_hand().ready(&key, props.episode.get()) else {
            return paper;
        };
        let setting = props.setting.get();
        let layout = set_once(&text.hybrid, &setting.into());
        let font = props.font.get();
        let (start, screen) = (props.start.get(), props.screen.get());
        pieces(&layout, setting, start, screen)
            .into_iter()
            .fold(paper, |paper, (ops, x, y)| draw(paper, ops, &font, x, y))
    })
    .size_full()
}

/// What there is to draw, and where its corner stands on the canvas. Columns start at its right.
fn pieces(
    layout: &Layout,
    setting: TextSetting,
    start: f32,
    screen: f32,
) -> Vec<(Vec<&Op>, f32, f32)> {
    let long = screen * f32::from(SCREENS);
    if setting.paged {
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // The number of a page.
        let first = (start / screen.max(1.0)).round().max(0.0) as usize;
        let pages = layout.pages.iter().skip(first).take(SCREENS.into());
        return pages
            .zip(1_u8..)
            .map(|(page, at)| {
                let x = f32::from(at).mul_add(-screen, long) + MARGIN;
                (page.iter().collect(), x, MARGIN)
            })
            .collect();
    }
    let (x, y) = if setting.vertical {
        (start + long - layout.content_width - MARGIN, MARGIN)
    } else {
        (MARGIN, MARGIN - start)
    };
    let seen = |op: &&Op| {
        let at = if setting.vertical { op.x + x } else { op.y + y };
        // Ruby and a glyph at the edge reach past where they start.
        at > op.size * -4.0 && at < op.size.mul_add(4.0, long)
    };
    let ops = layout.pages.iter().flatten().filter(seen).collect();
    vec![(ops, x, y)]
}

fn draw(paper: Painter, ops: Vec<&Op>, font: &str, x: f32, y: f32) -> Painter {
    let mut size = 0.0;
    ops.into_iter().fold(paper, |mut paper, op| {
        if op.size.to_bits() != f32::to_bits(size) {
            size = op.size;
            paper = paper.font(&format!("{size}px {font}"));
        }
        let (x, y) = (x + op.x, y + op.y);
        match op.turned {
            None => paper.fill_text(&op.text, x, y),
            Some(scale) => paper
                .save()
                .translate(size.mul_add(scale, x), y)
                .rotate(FRAC_PI_2)
                .scale(scale, scale)
                .fill_text(&op.text, 0.0, 0.0)
                .restore(),
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn layout(pages: usize) -> Layout {
        let op = |x: f32, y: f32| Op {
            text: "字".to_owned(),
            x,
            y,
            size: 10.0,
            turned: None,
        };
        Layout {
            content_width: 5000.0,
            content_height: 5000.0,
            pages: (0..pages)
                .map(|_| {
                    (0..500_u16)
                        .map(|i| op(f32::from(i) * 10.0, f32::from(i) * 10.0))
                        .collect()
                })
                .collect(),
        }
    }

    #[test]
    fn a_canvas_has_what_is_on_it_and_no_more() {
        let rows = TextSetting::default();
        let columns = TextSetting {
            vertical: true,
            ..rows
        };
        let paged = TextSetting {
            paged: true,
            ..columns
        };
        let whole = layout(1);
        for setting in [rows, columns] {
            for start in [0.0, 300.0, 2500.0] {
                let seen = pieces(&whole, setting, start, 300.0);
                let (ops, x, y) = &seen[0];
                assert!(ops.len() >= 120 && ops.len() < 135, "{}", ops.len());
                let along = |op: &Op| if setting.vertical { op.x + x } else { op.y + y };
                assert!(ops.iter().all(|op| along(op) > -50.0 && along(op) < 1250.0));
            }
        }
        // Columns begin at the right, a margin in.
        let (_, x, _) = pieces(&whole, columns, 0.0, 300.0)[0];
        assert!((x + 5000.0 + MARGIN - 1200.0).abs() < 0.01);
        // Pages follow each other to the left, and the last canvas has fewer.
        let at = |start| -> Vec<f32> {
            let six = layout(6);
            let seen = pieces(&six, paged, start, 300.0);
            seen.iter().map(|(_, x, _)| *x).collect()
        };
        assert_eq!(at(0.0), [916.0, 616.0, 316.0, 16.0]);
        assert_eq!(at(1200.0), [916.0, 616.0]);
    }
}
