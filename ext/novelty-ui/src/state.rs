//! What stands where there is nothing yet, or nothing at all.

use nsh_base::progress;
use nsh_core::{LiveRegion, prelude::*};

use crate::icon::{IconName, IconSize, glyph};
use crate::tokens::{ROW, SPACE, center, ink, line};
use crate::txt::{Kind, Tone, name, words};

#[derive(Clone, Debug, PartialEq, Props)]
pub struct EmptyStateProps {
    /// Over the title.
    pub icon: Prop<IconName>,
    /// What there is none of.
    pub title: Prop<SharedString>,
    /// Why, or what to do.
    pub description: Prop<Option<SharedString>>,
    /// What can be done about it.
    pub action: Prop<Option<Slot>>,
}

/// A page with nothing on it, and why.
#[component]
pub fn EmptyState(props: EmptyStateProps) -> impl IntoElement {
    center(view())
        .flex_1()
        .gap(px(SPACE.md))
        .p(px(SPACE.xl))
        .child(glyph(
            move || props.icon.get(),
            IconSize::Md,
            || Tone::Muted,
        ))
        .child(name(props.title, Kind::Body, Tone::Default).text_center())
        .child(dynamic(move || {
            props
                .description
                .get()
                .filter(|description| !description.is_empty())
                .map(|description| words(description, Kind::Small, Tone::Muted).text_center())
        }))
        .child(props.action.place(|slot| slot))
}

/// The bar of `ProgressBar`, and of `Loading`.
fn bar(
    label: impl Fn() -> SharedString + 'static,
    value: impl Fn() -> Option<f32> + Copy + 'static,
) -> impl IntoElement + Styled {
    progress()
        .value(move || value().unwrap_or(0.0))
        .indeterminate(move || value().is_none())
        .accessibility_label(move || Some(label()))
        .track_style(|s| s.h(px(SPACE.xs)).rounded_full().bg(line).overflow_hidden())
        .indicator_style(move |s| {
            s.h(px(SPACE.xs))
                .rounded_full()
                .bg(ink)
                .style_with(move |s| {
                    if value().is_some() {
                        return s;
                    }
                    let s = s.w(relative(0.33));
                    if reduce_motion() {
                        s
                    } else {
                        s.animation(KeyframeAnimation::new(Keyframes::Pulse).duration(1200.0))
                    }
                })
        })
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct ProgressBarProps {
    /// How far, 0 to 100; left out, that something is under way.
    pub value: Prop<Option<f32>>,
    /// What is under way, for a screen reader.
    pub label: Prop<SharedString>,
}

/// How far something is.
#[component]
pub fn ProgressBar(props: ProgressBarProps) -> impl IntoElement {
    bar(move || props.label.get(), move || props.value.get()).w_full()
}

/// That something is on its way, and what.
pub fn under_way(label: impl Fn() -> SharedString + Clone + 'static) -> View {
    // What is stored loads while its page still comes in, so it waits that long to show.
    let late = signal(false);
    drop(set_timeout(
        std::time::Duration::from_millis(400),
        move || {
            late.set(true);
        },
    ));
    center(view())
        .opacity(move || f32::from(late.get()))
        .gap(px(SPACE.md))
        .p(px(SPACE.lg))
        .child(bar(label.clone(), || None).w(px(3.0 * ROW)))
        .child(
            words(label, Kind::Small, Tone::Muted)
                .role(AccessibilityRole::Status)
                .accessibility_live_region(|| LiveRegion::Polite),
        )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct LoadingProps {
    /// 「読み込み中…」 when left out.
    #[prop(default = SharedString::from("読み込み中…"))]
    pub label: Prop<SharedString>,
}

/// That something is on its way.
#[component]
pub fn Loading(props: LoadingProps) -> impl IntoElement {
    under_way(move || props.label.get())
}
