//! What does something when it is pressed.

use nsh_core::prelude::*;

use crate::icon::{IconName, IconSize, glyph};
use crate::press::tapped;
use crate::tokens::{
    DURATION, RADIUS, SPACE, center, dimmed, faded, ink, plate, pressed, red, ring, rounded, row,
    surface, target,
};
use crate::txt::{Kind, Tone, name, words};

/// Which edge the words of a quiet button stand at.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PropEnum)]
pub enum Flush {
    Start,
    End,
}

/// What a button is for.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
pub enum Variant {
    /// The one main action of a screen.
    #[default]
    Primary,
    /// That one when it deletes.
    Destructive,
    /// Any other.
    Secondary,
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
    /// Its words start or end where the text around does: the room to press reaches past them.
    pub flush: Prop<Option<Flush>>,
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
        flush,
        disabled,
    } = props;
    rounded(row(nsh_base::button()), RADIUS.control)
        .on_press(move || cx.emit(ButtonEvent::Press))
        .disabled(disabled)
        .accessibility_label(move || Some(label.get()))
        .justify_center()
        .gap(px(SPACE.sm))
        .min_h(px(target()))
        .min_w(px(target()))
        .style_with(move |s| match flush.get() {
            Some(Flush::Start) => s.ml(px(-SPACE.sm)),
            Some(Flush::End) => s.mr(px(-SPACE.sm)),
            None => s,
        })
        .style_with(move |s| {
            let s = s.px(px(if variant.get() == Variant::Text {
                SPACE.sm
            } else {
                SPACE.md
            }));
            match variant.get() {
                Variant::Primary => s.bg(ink),
                Variant::Destructive => s.bg(red),
                Variant::Secondary => s.bg(plate),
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
    /// It is on every row of a list: muted, or they would be all there is to see.
    #[prop(default)]
    pub quiet: Prop<bool>,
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
    rounded(center(nsh_base::button()), RADIUS.control)
        .group()
        .on_press(move || cx.emit(ButtonEvent::Press))
        .disabled(props.disabled)
        .accessibility_label(move || Some(props.label.get()))
        .selected(on)
        .expanded(props.expanded)
        .w(px(target()))
        .h(px(target()))
        .focus_visible(ring)
        .disabled_style(faded)
        // What shows is smaller than the room for a finger.
        .child(
            rounded(center(view()), RADIUS.control)
                .w(px(SPACE.xl))
                .h(px(SPACE.xl))
                .style_with(move |s| if on.get() { s.bg(ink) } else { s })
                .group_active(move |s| {
                    s.style_with(move |s| if on.get() { dimmed(s) } else { pressed(s) })
                })
                .child(glyph(
                    move || props.icon.get(),
                    IconSize::Md,
                    move || {
                        if on.get() {
                            Tone::Inverse
                        } else if props.quiet.get() {
                            Tone::Muted
                        } else {
                            Tone::Default
                        }
                    },
                )),
        )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct ReadButtonProps {
    /// What it does.
    pub label: Prop<SharedString>,
    /// The one it opens, under the label.
    pub episode: Prop<Option<SharedString>>,
}

/// The main thing to do on a work's page.
#[component]
pub fn ReadButton(props: ReadButtonProps, cx: Scope<ButtonEvent>) -> impl IntoElement {
    let ReadButtonProps { label, episode } = props;
    rounded(nsh_base::button(), RADIUS.control)
        .on_press(move || cx.emit(ButtonEvent::Press))
        .accessibility_label(move || {
            Some(episode.get().map_or_else(
                || label.get(),
                |episode| format!("{}、{episode}", label.get()).into(),
            ))
        })
        .p(px(SPACE.md))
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

/// One of the things to do that share a line of the page.
#[component]
pub fn BarAction(props: BarActionProps, cx: Scope<ButtonEvent>) -> impl IntoElement {
    surface(row(tapped(view(), move || cx.emit(ButtonEvent::Press))))
        .role(AccessibilityRole::Button)
        .label(props.label)
        .disabled(props.disabled)
        .flex_1()
        .justify_center()
        .gap(px(SPACE.sm))
        .min_h(px(target()))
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
