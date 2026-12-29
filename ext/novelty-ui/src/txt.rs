//! Text: a step of the scale in one of the tones.

use nsh_core::element::StyleRefinement;
use nsh_core::prelude::*;

use crate::tokens::{SPACE, ink, muted, paper, popup, red, serif};

/// How large it is.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
pub enum Kind {
    /// Beside `body`.
    Small,
    #[default]
    Body,
    /// A page, or a number.
    Title,
    /// A work on its own page.
    Headline,
    /// What is read as prose. Titles are names, in the sans.
    Prose,
}

/// What it is written in.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
pub enum Tone {
    #[default]
    Default,
    Muted,
    /// On ink.
    Inverse,
    /// What deletes, and what failed.
    Destructive,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PropEnum)]
pub enum Weight {
    Regular,
    Medium,
    Semibold,
}

impl Kind {
    pub fn set(self, s: StyleRefinement) -> StyleRefinement {
        let (size, line, weight) = match self {
            Self::Small => (13.0, 20.0, Weight::Regular),
            Self::Body => (16.0, 24.0, Weight::Regular),
            Self::Title => (20.0, 28.0, Weight::Semibold),
            Self::Headline => (24.0, 32.0, Weight::Semibold),
            Self::Prose => (16.0, 29.0, Weight::Regular),
        };
        let s = weight.set(s.text_size(px(size)).line_height(px(line)));
        if self == Self::Prose {
            s.font_family(serif())
        } else {
            s
        }
    }
}

impl Tone {
    pub fn color(self) -> AdaptiveColor {
        match self {
            Self::Default => ink(),
            Self::Muted => muted(),
            Self::Inverse => paper(),
            Self::Destructive => red(),
        }
    }
}

impl Weight {
    fn set(self, s: StyleRefinement) -> StyleRefinement {
        s.font_weight(match self {
            Self::Regular => FontWeight::NORMAL,
            Self::Medium => FontWeight::MEDIUM,
            Self::Semibold => FontWeight::SEMIBOLD,
        })
    }
}

/// Text inside a component. Chain what else it needs.
pub fn words(content: impl IntoReactive<SharedString>, kind: Kind, tone: Tone) -> Text {
    text(content)
        .style_with(move |s| kind.set(s))
        .text_color(move || tone.color())
}

/// The name of a control or a part, which stands out from what it says.
pub fn name(content: impl IntoReactive<SharedString>, kind: Kind, tone: Tone) -> Text {
    // After the weight of its kind, which would win over one set at once.
    words(content, kind, tone).style_with(|s| Weight::Semibold.set(s))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TxtProps {
    /// The words.
    pub children: Prop<SharedString>,
    /// How large it is.
    #[prop(default)]
    pub kind: Prop<Kind>,
    /// What it is written in.
    #[prop(default)]
    pub tone: Prop<Tone>,
    /// That of its `kind` when left out.
    pub weight: Prop<Option<Weight>>,
    /// The most lines it takes.
    pub lines: Prop<Option<u32>>,
    /// Its lines are centered.
    #[prop(default)]
    pub center: Prop<bool>,
    /// Its digits are as wide as each other: numbers under numbers.
    #[prop(default)]
    pub digits: Prop<bool>,
}

/// All text on the screens: a step of the scale in one of the tones.
#[component]
pub fn Txt(props: TxtProps) -> impl IntoElement {
    text(props.children)
        .text_color(move || props.tone.get().color())
        .number_of_lines(move || props.lines.get().unwrap_or(0))
        .style_with(move |s| {
            let s = props.kind.get().set(s);
            let s = match props.weight.get() {
                Some(weight) => weight.set(s),
                None => s,
            };
            let s = if props.center.get() {
                s.text_center()
            } else {
                s
            };
            if props.digits.get() {
                s.tabular_nums()
            } else {
                s
            }
        })
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct PillProps {
    /// The words.
    pub children: Prop<SharedString>,
}

/// A few words that lie on the paper.
#[component]
pub fn Pill(props: PillProps) -> impl IntoElement {
    popup(name(props.children, Kind::Small, Tone::Default))
        .rounded_full()
        .px(px(SPACE.md))
        .py(px(SPACE.xs))
}
