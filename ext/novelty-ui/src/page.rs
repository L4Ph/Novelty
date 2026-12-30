//! What a page is laid out with, for what is no row.

use nsh_core::prelude::*;

use crate::tokens::SPACE;

/// How far what is in an `Inset` is apart.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
pub enum Gap {
    /// From a line of text to the next.
    Xs,
    /// Controls that belong together.
    Sm,
    #[default]
    Md,
    /// Parts that tell of one thing.
    Lg,
    /// What stands for itself.
    Xl,
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct InsetProps {
    /// How far apart what is in it is.
    #[prop(default)]
    pub gap: Prop<Gap>,
    /// What stands there.
    pub children: Prop<Children>,
}

/// What stands between the margins of the page, with as much room above and below as a row has.
#[component]
pub fn Inset(props: InsetProps) -> impl IntoElement {
    view()
        .px(px(SPACE.lg))
        .py(px(SPACE.md))
        .gap(move || {
            px(match props.gap.get() {
                Gap::Xs => SPACE.xs,
                Gap::Sm => SPACE.sm,
                Gap::Md => SPACE.md,
                Gap::Lg => SPACE.lg,
                Gap::Xl => SPACE.xl,
            })
        })
        .child(props.children)
}
