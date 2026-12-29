//! What does something when it is pressed.

use nsh_core::prelude::*;

use crate::icon::{IconName, IconSize, glyph};
use crate::press::tapped;
use crate::tokens::{
    DURATION, EDGE, RADIUS, ROW, SPACE, center, dimmed, faded, ink, muted, pressed, red, ring, row,
    target,
};
use crate::txt::{Kind, Tone, name, words};

/// What a button is for.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
pub enum Variant {
    /// The one main action of a screen.
    #[default]
    Primary,
    /// That one when it deletes.
    Destructive,
    /// Any other.
    Outline,
    /// A quiet one.
    Text,
}

impl Variant {
    const fn filled(self) -> bool {
        matches!(self, Self::Primary | Self::Destructive)
    }

    const fn tone(self) -> Tone {
        if self.filled() {
            Tone::Inverse
        } else {
            Tone::Default
        }
    }
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct ButtonProps {
    /// What it does.
    pub label: Prop<SharedString>,
    /// What it is for.
    #[prop(default)]
    pub variant: Prop<Variant>,
    /// Before the label.
    pub icon: Prop<Option<IconName>>,
    /// It cannot be done now.
    #[prop(default)]
    pub disabled: Prop<bool>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum ButtonEvent {
    /// It was pressed.
    Press,
}

/// Something to do, by its name.
#[component]
pub fn Button(props: ButtonProps, cx: Scope<ButtonEvent>) -> impl IntoElement {
    let ButtonProps {
        label,
        variant,
        icon: before,
        disabled,
    } = props;
    row(nsh_base::button())
        .on_press(move || cx.emit(ButtonEvent::Press))
        .disabled(disabled)
        .accessibility_label(move || Some(label.get()))
        .justify_center()
        .gap(px(SPACE.sm))
        .min_h(px(target()))
        .min_w(px(target()))
        .rounded(px(RADIUS.control))
        .style_with(move |s| {
            let s = s.px(px(if variant.get() == Variant::Text {
                SPACE.sm
            } else {
                SPACE.lg
            }));
            match variant.get() {
                Variant::Primary => s.bg(ink),
                Variant::Destructive => s.bg(red),
                Variant::Outline => s.border(px(EDGE)).border_color(muted),
                Variant::Text => s,
            }
        })
        .transition_colors()
        .transition_opacity()
        .duration(DURATION.instant)
        .active(move |s| {
            s.style_with(move |s| {
                if variant.get().filled() {
                    dimmed(s)
                } else {
                    pressed(s)
                }
            })
        })
        .focus_visible(ring)
        .disabled_style(faded)
        .child(dynamic(move || {
            before
                .get()
                .map(|before| glyph(move || before, IconSize::Md, move || variant.get().tone()))
        }))
        .child(
            name(label, Kind::Body, Tone::Default).text_color(move || variant.get().tone().color()),
        )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct IconButtonProps {
    /// What it shows.
    pub icon: Prop<IconName>,
    /// What it does, for a screen reader.
    pub label: Prop<SharedString>,
    /// What it stands for is in effect.
    #[prop(default)]
    pub on: Prop<bool>,
    /// What it opens is open.
    pub expanded: Prop<Option<bool>>,
    /// It cannot be done now.
    #[prop(default)]
    pub disabled: Prop<bool>,
}

/// Something to do, by a picture of it.
#[component]
pub fn IconButton(props: IconButtonProps, cx: Scope<ButtonEvent>) -> impl IntoElement {
    let on = props.on;
    center(nsh_base::button())
        .on_press(move || cx.emit(ButtonEvent::Press))
        .disabled(props.disabled)
        .accessibility_label(move || Some(props.label.get()))
        .selected(on)
        .expanded(props.expanded)
        .w(px(target()))
        .h(px(target()))
        .rounded(px(RADIUS.control))
        .style_with(move |s| if on.get() { s.bg(ink) } else { s })
        .active(pressed)
        .focus_visible(ring)
        .disabled_style(faded)
        .child(glyph(
            move || props.icon.get(),
            IconSize::Md,
            move || {
                if on.get() {
                    Tone::Inverse
                } else {
                    Tone::Default
                }
            },
        ))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct ReadButtonProps {
    /// What it does.
    pub label: Prop<SharedString>,
    /// The one it opens, under the label.
    pub episode: Prop<Option<SharedString>>,
}

/// The main thing to do on a work's page: the whole band reads.
#[component]
pub fn ReadButton(props: ReadButtonProps, cx: Scope<ButtonEvent>) -> impl IntoElement {
    let ReadButtonProps { label, episode } = props;
    nsh_base::button()
        .on_press(move || cx.emit(ButtonEvent::Press))
        .accessibility_label(move || {
            Some(episode.get().map_or_else(
                || label.get(),
                |episode| format!("{}、{episode}", label.get()).into(),
            ))
        })
        .p(px(SPACE.page))
        .bg(ink)
        .transition_opacity()
        .duration(DURATION.instant)
        .active(dimmed)
        .focus_visible(ring)
        .child(name(label, Kind::Body, Tone::Inverse))
        .child(dynamic(move || {
            episode
                .get()
                .map(|episode| words(episode, Kind::Small, Tone::Inverse).number_of_lines(2))
        }))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct BarActionProps {
    /// Before its name.
    pub icon: Prop<IconName>,
    /// What it does.
    pub label: Prop<SharedString>,
    /// It cannot be done now.
    #[prop(default)]
    pub disabled: Prop<bool>,
}

/// One of the things to do that share a bar across the page.
#[component]
pub fn BarAction(props: BarActionProps, cx: Scope<ButtonEvent>) -> impl IntoElement {
    row(tapped(view(), move || cx.emit(ButtonEvent::Press)))
        .role(AccessibilityRole::Button)
        .label(props.label)
        .disabled(props.disabled)
        .flex_1()
        .justify_center()
        .gap(px(SPACE.sm))
        .min_h(px(ROW))
        .active(pressed)
        .focus_visible(ring)
        .disabled_style(faded)
        .child(glyph(
            move || props.icon.get(),
            IconSize::Sm,
            || Tone::Default,
        ))
        .child(name(props.label, Kind::Small, Tone::Default))
}
