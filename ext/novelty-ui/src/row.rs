//! Rows: what tells, opens or sets one thing, across the page. There is one way to draw a row, on
//! any page: `bar`, from margin to margin on the paper. The room in them parts one from the next, and
//! there is no line. What is on a surface (`tokens::surface`) is no row: it is pressed, written in, or
//! tells something first.

use nsh_base::{SliderValue, checkbox, radio, radio_group, slider, switch};
use nsh_core::geometry::Axis;
use nsh_core::prelude::*;

use crate::button::{Variant, button};
use crate::icon::{IconName, IconSize, glyph};
use crate::panel::{held, menu_item};
use crate::press::tapped;
use crate::tokens::{
    DURATION, EDGE, ICON_MD, RADIUS, ROW, SPACE, center, ink, inner_ring, line, muted, paper,
    pressed, ring, rounded, row, surface, target,
};
use crate::txt::{Kind, Tone, name, words};

fn bar<S: Styled>(s: S) -> S {
    row(s)
        .gap(px(SPACE.md))
        .min_h(px(ROW))
        .px(px(SPACE.lg))
        .py(px(SPACE.md))
}

/// What a row is of.
fn titled(title: impl IntoReactive<SharedString>, tone: Tone) -> Text {
    words(title, Kind::Body, tone).style_with(|s| s.font_weight(FontWeight::MEDIUM))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct EntryTitleProps {
    /// The words.
    pub children: Prop<SharedString>,
    /// The most lines it takes.
    pub lines: Prop<Option<u32>>,
    /// It is behind the user already.
    #[prop(default)]
    pub past: Prop<bool>,
}

/// What an `Entry` is of.
#[component]
pub fn EntryTitle(props: EntryTitleProps) -> impl IntoElement {
    titled(props.children, Tone::Default)
        .text_color(move || {
            if props.past.get() {
                Tone::Muted.color()
            } else {
                Tone::Default.color()
            }
        })
        .number_of_lines(move || props.lines.get().unwrap_or(0))
}

/// Something else to do with an `Entry`.
#[derive(Clone, Debug, PartialEq, Eq, JsObject)]
pub struct EntryChoice {
    /// What it stands for.
    pub value: SharedString,
    pub label: SharedString,
    /// It deletes.
    #[prop(default)]
    pub destructive: bool,
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct EntryProps {
    /// What it is called, over its menu.
    pub title: Prop<SharedString>,
    /// What a screen reader says of all that is in it.
    pub label: Prop<SharedString>,
    /// At its right: what is to be known of it at a glance.
    pub note: Prop<Option<SharedString>>,
    /// What else can be done with it: a held finger opens these, and a screen reader offers them, so
    /// that nothing is for those alone who can hold a finger on it.
    #[prop(default)]
    pub menu: Prop<Vec<EntryChoice>>,
    /// The one thing that is done often enough to be seen, at the right end.
    pub action: Prop<Option<Slot>>,
    /// Its `EntryTitle`, and what there is to say below.
    pub children: Prop<Children>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum EntryEvent {
    /// It was pressed.
    Press,
    /// Something of its menu was chosen.
    #[args(value)]
    Choose(SharedString),
}

/// One of the things of a list, to open. A swipe along it is no press.
#[component]
pub fn Entry(props: EntryProps, cx: Scope<EntryEvent>) -> impl IntoElement {
    let EntryProps {
        title,
        label,
        note,
        menu,
        action,
        children,
    } = props;
    let pressable = bar(tapped(view(), move || cx.emit(EntryEvent::Press)))
        .items_baseline()
        .flex_1()
        .role(AccessibilityRole::Button)
        .label(label)
        .accessibility_actions(move || {
            menu.get()
                .into_iter()
                .map(|choice| nsh_core::AccessibilityActionDef {
                    name: choice.value.as_ref().into(),
                    label: Some(choice.label.as_ref().into()),
                })
                .collect::<Vec<_>>()
        })
        .on_accessibility_action(move |value: &str| {
            cx.emit(EntryEvent::Choose(value.to_owned().into()));
        })
        .active(pressed)
        .focus_visible(inner_ring)
        .child(view().flex_1().gap(px(SPACE.xs)).child(children))
        .child(dynamic(move || {
            note.get().map(|note| words(note, Kind::Small, Tone::Muted))
        }));
    held(
        title,
        move || menu.with(Vec::is_empty),
        row(view())
            .child(pressable)
            // Its icon stands where the text of other rows ends.
            .child(action.place(|slot| slot.pr(px(SPACE.sm)))),
    )
    .child(each(
        menu,
        |choice: &EntryChoice| choice.value.clone(),
        move |choice, _| {
            let of = choice.get_untracked();
            menu_item(of.label, of.destructive, move || {
                cx.emit(EntryEvent::Choose(of.value.clone()));
            })
        },
    ))
}

/// What a row of settings says, whatever stands at its right.
fn row_text(
    title: impl IntoReactive<SharedString>,
    subtitle: impl Fn() -> Option<SharedString> + 'static,
) -> View {
    view()
        .flex_1()
        .gap(px(SPACE.xs))
        .child(titled(title, Tone::Default))
        .child(dynamic(move || {
            subtitle().map(|subtitle| words(subtitle, Kind::Small, Tone::Muted))
        }))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct ListItemProps {
    /// What it opens.
    pub title: Prop<SharedString>,
    /// More of it, under the title.
    pub subtitle: Prop<Option<SharedString>>,
    /// Leaves the app, and shows that it does.
    #[prop(default)]
    pub external: Prop<bool>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum ListItemEvent {
    /// It was pressed.
    Press,
}

/// A row that opens something.
#[component]
pub fn ListItem(props: ListItemProps, cx: Scope<ListItemEvent>) -> impl IntoElement {
    let ListItemProps {
        title,
        subtitle,
        external,
    } = props;
    bar(tapped(view(), move || cx.emit(ListItemEvent::Press)))
        .role(move || {
            if external.get() {
                AccessibilityRole::Link
            } else {
                AccessibilityRole::Button
            }
        })
        .active(pressed)
        .focus_visible(inner_ring)
        .child(row_text(title, move || subtitle.get()))
        .child(when(external, || {
            glyph(|| IconName::ArrowSquareOut, IconSize::Sm, || Tone::Muted)
        }))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct StatProps {
    /// What it tells of.
    pub label: Prop<SharedString>,
    /// What it tells.
    pub value: Prop<SharedString>,
}

/// A row that only tells.
#[component]
pub fn Stat(props: StatProps) -> impl IntoElement {
    bar(view())
        .child(row_text(props.label, || None))
        .child(words(props.value, Kind::Body, Tone::Muted))
}

fn heading(title: impl IntoReactive<SharedString>) -> Text {
    name(title, Kind::Small, Tone::Muted)
        .role(AccessibilityRole::Header)
        .accessibility_level(2)
        .pb(px(SPACE.sm))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct SectionHeaderProps {
    /// What they are.
    pub title: Prop<SharedString>,
    /// What is to be known of them all, or done, at the right.
    pub children: Prop<Children>,
}

/// The title of the rows below it. With the room in the row above, it is `SPACE.xl` from its text.
#[component]
pub fn SectionHeader(props: SectionHeaderProps) -> impl IntoElement {
    headed(heading(props.title).flex_1()).child(props.children)
}

fn headed(heading: Text) -> View {
    view()
        .flex_row()
        .items_baseline()
        .gap(px(SPACE.md))
        .px(px(SPACE.lg))
        .pt(px(SPACE.lg))
        .child(heading)
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct ListGroupProps {
    /// Their title.
    pub title: Prop<Option<SharedString>>,
    /// What is to be known of them, below.
    pub note: Prop<Option<SharedString>>,
    /// The rows.
    pub children: Prop<Children>,
}

/// Rows of settings that belong together, under their title.
#[component]
pub fn ListGroup(props: ListGroupProps) -> impl IntoElement {
    let ListGroupProps {
        title,
        note,
        children,
    } = props;
    view()
        .child(dynamic(move || {
            title.get().map(|title| headed(heading(title)))
        }))
        .child(children)
        .child(dynamic(move || {
            note.get().map(|note| {
                words(note, Kind::Small, Tone::Muted)
                    .px(px(SPACE.lg))
                    .pb(px(SPACE.md))
            })
        }))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct NoticeProps {
    /// What there is to tell.
    pub text: Prop<SharedString>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum NoticeEvent {
    /// Its button asks again; there is none when nothing listens.
    Retry,
}

/// Something the page has to tell first, and what can be done about it.
#[component]
pub fn Notice(props: NoticeProps, cx: Scope<NoticeEvent>) -> impl IntoElement {
    surface(row(view()))
        .gap(px(SPACE.md))
        .min_h(px(ROW))
        .px(px(SPACE.md))
        .py(px(SPACE.sm))
        .mx(px(SPACE.lg))
        .mb(px(SPACE.md))
        .child(glyph(
            || IconName::WarningCircle,
            IconSize::Md,
            || Tone::Muted,
        ))
        .child(
            words(props.text, Kind::Small, Tone::Default)
                .role(AccessibilityRole::Alert)
                .flex_1(),
        )
        .child(when(
            move || cx.has_listeners(),
            move || {
                button()
                    .label("再試行")
                    .variant(Variant::Text)
                    .on_press(move || cx.emit(NoticeEvent::Retry))
            },
        ))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct CheckRowProps {
    /// What it stands for.
    pub label: Prop<SharedString>,
    /// It is on.
    pub checked: Prop<bool>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum CheckEvent {
    /// A press asks for this value.
    #[args(checked)]
    Change(bool),
}

/// One of several that may each be on, by its name.
#[component]
pub fn CheckRow(props: CheckRowProps, cx: Scope<CheckEvent>) -> impl IntoElement {
    let CheckRowProps { label, checked } = props;
    row(checkbox())
        .checked(checked)
        .on_change(move |next: &bool| cx.emit(CheckEvent::Change(*next)))
        .accessibility_label(move || Some(label.get()))
        .gap(px(SPACE.sm))
        .min_h(px(target()))
        .active(|s| pressed(rounded(s, RADIUS.control)))
        .focus_visible(ring)
        .indicator_style(move |s| {
            rounded(center(s), RADIUS.check)
                .w(px(ICON_MD))
                .h(px(ICON_MD))
                .border(px(EDGE))
                .border_color(move || if checked.get() { ink() } else { muted() })
                .bg(move || {
                    if checked.get() {
                        ink()
                    } else {
                        AdaptiveColor::TRANSPARENT
                    }
                })
        })
        .indicator(when(checked, || {
            glyph(|| IconName::Check, IconSize::Sm, || Tone::Inverse)
        }))
        .child(words(label, Kind::Body, Tone::Default))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct SwitchRowProps {
    /// What it sets.
    pub title: Prop<SharedString>,
    /// More of it, under the title.
    pub subtitle: Prop<Option<SharedString>>,
    /// It is on.
    pub checked: Prop<bool>,
}

/// Where the thumb of a switch is while it is on: as far from the right as from the left when off.
const ON: f32 = ROW - EDGE - EDGE - ICON_MD - SPACE.xs;

/// A setting that is on or off. On is filled, off only drawn: off is never the stronger of the two.
#[component]
pub fn SwitchRow(props: SwitchRowProps, cx: Scope<CheckEvent>) -> impl IntoElement {
    let SwitchRowProps {
        title,
        subtitle,
        checked,
    } = props;
    bar(view())
        .child(row_text(title, move || subtitle.get()))
        .child(
            switch()
                .checked(checked)
                .on_change(move |next: &bool| cx.emit(CheckEvent::Change(*next)))
                .accessibility_label(move || Some(title.get()))
                .accessibility_hint(subtitle)
                .min_h(px(target()))
                .min_w(px(ROW))
                .justify_center()
                .items_end()
                .focus_visible(ring)
                .track_style(move |s| {
                    s.w(px(ROW))
                        .h(px(SPACE.xl))
                        .rounded_full()
                        .border(px(EDGE))
                        .justify_center()
                        .border_color(move || if checked.get() { ink() } else { muted() })
                        .bg(move || {
                            if checked.get() {
                                ink()
                            } else {
                                AdaptiveColor::TRANSPARENT
                            }
                        })
                })
                .thumb_style(move |s| {
                    s.w(px(ICON_MD))
                        .h(px(ICON_MD))
                        .rounded_full()
                        .bg(move || if checked.get() { paper() } else { muted() })
                        .translate_x(move || px(if checked.get() { ON } else { SPACE.xs }))
                        .transition_transform()
                        .transition_colors()
                        .duration(move || if reduce_motion() { 0.0 } else { DURATION.fast })
                }),
        )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct SliderRowProps {
    /// What it sets.
    pub label: Prop<SharedString>,
    /// Where it is.
    pub value: Prop<f64>,
    /// The least it can be.
    pub min: Prop<f64>,
    /// The most it can be.
    pub max: Prop<f64>,
    /// From one value to the next.
    pub step: Prop<f64>,
    /// How many digits of its value show after the point.
    #[prop(default)]
    pub digits: Prop<u32>,
}

#[derive(Clone, Debug, PartialEq, Event)]
pub enum SliderRowEvent {
    /// A finger is at this value.
    #[args(value)]
    Change(f64),
    /// The finger lifted.
    ChangeEnd,
}

/// A setting that is a number. `onChange` previews, `onChangeEnd` commits.
#[component]
pub fn SliderRow(props: SliderRowProps, cx: Scope<SliderRowEvent>) -> impl IntoElement {
    let SliderRowProps {
        label,
        value,
        min,
        max,
        step,
        digits,
    } = props;
    view()
        .px(px(SPACE.lg))
        .pt(px(SPACE.md))
        .child(
            row(view())
                .child(titled(label, Tone::Default).flex_1())
                .child(name(
                    move || -> SharedString {
                        format!("{:.*}", digits.get() as usize, value.get()).into()
                    },
                    Kind::Body,
                    Tone::Default,
                )),
        )
        .child(
            slider()
                .value(move || Some(SliderValue::from(value.get())))
                .min(min)
                .max(max)
                .step(step)
                .on_change(move |value: &SliderValue| {
                    cx.emit(SliderRowEvent::Change(value.start()));
                })
                .on_change_end(move |_: &SliderValue| cx.emit(SliderRowEvent::ChangeEnd))
                .accessibility_label(move || Some(label.get()))
                .min_h(px(target()))
                .track_style(|s| s.h(px(SPACE.xl)).justify_center())
                .indicator_style(|s| s.h(px(SPACE.xs)).rounded_full().bg(line))
                .range_style(|s| s.rounded_full().bg(ink))
                .thumb_style(|s| s.w(px(ICON_MD)).h(px(ICON_MD)).rounded_full().bg(ink)),
        )
}

/// One of the things to choose from.
#[derive(Clone, Debug, PartialEq, Eq, JsObject)]
pub struct Choice {
    /// What it stands for.
    pub value: SharedString,
    pub title: SharedString,
    pub description: Option<SharedString>,
}

/// The rows of `RadioRows` and of a `SelectField`'s sheet.
pub fn choices(
    label: Prop<SharedString>,
    options: Prop<Vec<Choice>>,
    value: Prop<SharedString>,
    on_choose: impl Fn(SharedString) + Clone + 'static,
) -> impl IntoElement {
    radio_group()
        .accessibility_label(move || Some(label.get()))
        .axis(Some(Axis::Vertical))
        .child(each(
            options,
            |option: &Choice| option.value.clone(),
            move |option, _| {
                let chosen = move || option.with(|option| option.value == value.get());
                let on_choose = on_choose.clone();
                bar(radio())
                    .checked(chosen)
                    .on_change(move |_: &bool| on_choose(option.get_untracked().value))
                    .accessibility_label(move || Some(option.get().title))
                    .active(pressed)
                    .focus_visible(inner_ring)
                    .child(row_text(
                        move || option.get().title,
                        move || option.get().description,
                    ))
                    .child(when(chosen, || {
                        glyph(|| IconName::Check, IconSize::Md, || Tone::Default)
                    }))
            },
        ))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct RadioRowsProps {
    /// What is chosen, for a screen reader.
    pub label: Prop<SharedString>,
    /// What there is to choose from.
    pub options: Prop<Vec<Choice>>,
    /// The chosen one.
    pub value: Prop<SharedString>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum ChoiceEvent {
    /// Another was pressed.
    #[args(value)]
    Change(SharedString),
}

/// One of several, the chosen one checked at its right.
#[component]
pub fn RadioRows(props: RadioRowsProps, cx: Scope<ChoiceEvent>) -> impl IntoElement {
    choices(props.label, props.options, props.value, move |value| {
        cx.emit(ChoiceEvent::Change(value));
    })
}
