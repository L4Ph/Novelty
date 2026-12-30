//! A page among others, small enough to choose from.

use nsh_core::prelude::*;

use crate::icon::{IconName, IconSize, glyph};
use crate::tokens::{CARD, SPACE, paper, row};
use crate::txt::{Kind, Tone, words};

#[derive(Clone, Debug, PartialEq, Props)]
pub struct CardHeadProps {
    /// What the page is called.
    pub title: Prop<SharedString>,
    /// It is the one the user was at: a bookmark is in it.
    #[prop(default)]
    pub marked: Prop<bool>,
}

/// The head of a page that is a card: the page starts below it. The app makes the card, `CARD.scale`
/// of the page, for the page is the app's to move.
#[component]
pub fn CardHead(props: CardHeadProps) -> impl IntoElement {
    row(view())
        .h(px(CARD.head))
        .px(px(CARD.edge))
        .gap(px(SPACE.md))
        .bg(paper)
        // Its height is counted on by those that lie behind: text does not make it grow.
        .child(
            words(props.title, Kind::Title, Tone::Default)
                .number_of_lines(1)
                .max_font_size_multiplier(1.3)
                .flex_1(),
        )
        .child(when(props.marked, || {
            glyph(
                || IconName::BookmarkSimpleFill,
                IconSize::Md,
                || Tone::Default,
            )
        }))
}
