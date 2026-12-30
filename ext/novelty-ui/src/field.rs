//! What is written in, or picked from many.

use nsh_base::{Input, input};
use nsh_core::prelude::*;

use crate::icon::{IconName, IconSize, glyph};
use crate::panel::sheet_of;
use crate::row::{Choice, ChoiceEvent, choices};
use crate::tokens::{SPACE, foot, ink, muted, pressed, ring, row, surface, target};
use crate::txt::{Kind, Tone, name, words};

/// The box is for what is written in, or picked from many.
fn shell<S: Styled>(s: S) -> S {
    surface(s)
        .min_h(px(target()))
        .px(px(SPACE.md))
        .py(px(SPACE.sm))
}

fn named(label: Prop<SharedString>) -> View {
    view()
        .gap(px(SPACE.xs))
        .child(name(label, Kind::Small, Tone::Default))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct FieldProps {
    /// Its name, over it.
    pub label: Prop<SharedString>,
    /// What is in it.
    pub value: Prop<SharedString>,
    /// What shows while it is empty.
    pub placeholder: Prop<Option<SharedString>>,
    /// Its return key searches, and says so.
    #[prop(default)]
    pub search: Prop<bool>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum FieldEvent {
    /// What is in it now.
    #[args(value)]
    Change(SharedString),
    /// The return key was pressed.
    Submit,
}

/// A named box to write in.
#[component]
pub fn Field(props: FieldProps, cx: Scope<FieldEvent>) -> impl IntoElement {
    let FieldProps {
        label,
        value,
        placeholder,
        search,
    } = props;
    let entry: Input = shell(input())
        .value(move || value.get().to_string())
        .placeholder(move || placeholder.get().unwrap_or_default().to_string())
        .on_change(move |text: &str| cx.emit(FieldEvent::Change(text.to_owned().into())))
        .return_key_type(move || {
            if search.get() {
                ReturnKeyType::Search
            } else {
                ReturnKeyType::Done
            }
        })
        .on_submit(move |_: &str| cx.emit(FieldEvent::Submit))
        .label(label)
        .text_color(ink)
        .style_with(|s| Kind::Body.set(s))
        .placeholder_color(move || color(muted()))
        .caret_color(move || color(ink()))
        .focus(ring);
    named(label).child(entry)
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct CheckGroupProps {
    /// What they are about, over them.
    pub label: Prop<SharedString>,
    /// The `CheckRow`s.
    pub children: Prop<Children>,
}

/// Several that may each be on, under a name as a `Field` has it.
#[component]
pub fn CheckGroup(props: CheckGroupProps) -> impl IntoElement {
    named(props.label).child(
        row(view())
            .flex_wrap()
            .gap_x(px(SPACE.md))
            .child(props.children),
    )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct SelectFieldProps {
    /// Its name, over it.
    pub label: Prop<SharedString>,
    /// The chosen one.
    pub value: Prop<SharedString>,
    /// What there is to choose from.
    pub items: Prop<Vec<Choice>>,
}

/// Past this many, the choices rest at half the screen.
const SHORT: usize = 7;

/// One of many. The base's `Select` opens over the whole screen and no swipe closes it.
#[component]
pub fn SelectField(props: SelectFieldProps, cx: Scope<ChoiceEvent>) -> impl IntoElement {
    let SelectFieldProps {
        label,
        value,
        items,
    } = props;
    let open = signal(false);
    let current = move || -> SharedString {
        items.with(|items| {
            items
                .iter()
                .find(|item| item.value == value.get())
                .map_or_else(SharedString::default, |item| item.title.clone())
        })
    };
    named(label)
        .child(
            row(shell(nsh_base::button()))
                .on_press(move || open.set(true))
                .expanded(move || Some(open.get()))
                .has_popup(true)
                .accessibility_label(move || Some(format!("{}、{}", label.get(), current()).into()))
                .gap(px(SPACE.sm))
                .active(pressed)
                .focus_visible(ring)
                .child(words(current, Kind::Body, Tone::Default).flex_1())
                .child(glyph(|| IconName::CaretDown, IconSize::Sm, || Tone::Muted)),
        )
        .child(
            sheet_of(
                label,
                move || open.get(),
                move || items.with(Vec::len) > SHORT,
                move || open.set(false),
            )
            .child(dynamic(move || {
                scroll()
                    .flex_shrink(1.0)
                    .child(
                        view()
                            .pb(foot)
                            .child(choices(label, items, value, move |value| {
                                open.set(false);
                                cx.emit(ChoiceEvent::Change(value));
                            })),
                    )
            })),
        )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct FrameProps {
    /// What is in it.
    pub children: Prop<Children>,
}

/// A box around what is not in the app's own words.
#[component]
pub fn Frame(props: FrameProps) -> impl IntoElement {
    shell(view()).child(props.children)
}
