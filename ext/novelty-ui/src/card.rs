//! A page among others, small enough to choose from.

use nsh_core::prelude::*;

use crate::tokens::{CARD, SPACE, paper, row};
use crate::txt::{Kind, Tone, words};

#[derive(Clone, Debug, PartialEq, Props)]
pub struct CardHeadProps {
    /// What the page is called.
    pub title: Prop<SharedString>,
    /// What is to be known of it, at the right.
    pub note: Prop<Option<SharedString>>,
}

/// The head of a page that is a card: the page starts below it. The app makes the card, `CARD.scale`
/// of the page, for the page is the app's to move.
#[component]
pub fn CardHead(props: CardHeadProps) -> impl IntoElement {
    let note = props.note;
    // Its height is counted on by those that lie behind: text does not make it grow.
    let line = |text: Text| text.number_of_lines(1).max_font_size_multiplier(1.3);
    row(view())
        .h(px(CARD.head))
        .px(px(CARD.edge))
        .gap(px(SPACE.md))
        .bg(paper)
        .child(line(words(props.title, Kind::Title, Tone::Default)).flex_1())
        .child(when(
            move || note.with(Option::is_some),
            move || {
                line(words(
                    move || note.get().unwrap_or_default(),
                    Kind::Body,
                    Tone::Muted,
                ))
            },
        ))
}
