//! What a page is called, and where else one can go from it.

use nsh_base::{tab, toggle, toggle_group};
use nsh_core::geometry::Axis;
use nsh_core::prelude::*;

use crate::button::icon_button;
use crate::icon::{IconName, IconSize, glyph};
use crate::row::ChoiceEvent;
use crate::tokens::{
    ICON_MD, RADIUS, ROW, SPACE, center, dimmed, ink, paper, plate, pressed, ring, rounded, row,
    target,
};
use crate::txt::{Kind, Tone, name, words};

/// One of the tabs.
#[derive(Clone, Debug, PartialEq, Eq, JsObject)]
pub struct TabOption {
    /// What it stands for.
    pub value: SharedString,
    pub label: SharedString,
}

/// Where a tab stands along the others.
#[derive(Clone, Copy, Debug, Default, PartialEq, JsObject)]
pub struct TabFrame {
    pub x: f32,
    pub width: f32,
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TabsProps {
    /// What they are, for a screen reader.
    pub label: Prop<SharedString>,
    /// The chosen one.
    pub value: Prop<SharedString>,
    /// All of them.
    pub options: Prop<Vec<TabOption>>,
    /// The ink of the chosen one, where the app moves it: over pages that a finger drags. Left out,
    /// the chosen tab is filled.
    pub ink: Prop<Option<Slot>>,
}

#[derive(Clone, Debug, PartialEq, Event)]
pub enum TabsEvent {
    /// Another was pressed.
    #[args(value)]
    Change(SharedString),
    /// Where each of them stands, once all do.
    #[args(frames)]
    Measure(Vec<TabFrame>),
}

const fn chosen_tone(chosen: bool) -> Tone {
    if chosen { Tone::Default } else { Tone::Muted }
}

fn tab_words(
    label: impl IntoReactive<SharedString>,
    kind: Kind,
    chosen: impl Fn() -> bool + Copy + 'static,
) -> Text {
    words(label, kind, Tone::Default)
        .text_color(move || chosen_tone(chosen()).color())
        .style_with(move |s| {
            s.font_weight(if chosen() {
                FontWeight::SEMIBOLD
            } else {
                FontWeight::NORMAL
            })
        })
}

/// What is seen of a tab, with its name on it: less than the room for a finger.
fn chip(view: View) -> View {
    rounded(center(view), RADIUS.control)
        .px(px(SPACE.sm))
        .py(px(SPACE.xs))
}

/// Text tabs that share the width; past it, they scroll.
#[component]
pub fn Tabs(props: TabsProps, cx: Scope<TabsEvent>) -> impl IntoElement {
    let TabsProps {
        label,
        value,
        options,
        ink: moved,
    } = props;
    let frames = signal(Vec::<TabFrame>::new());
    effect(move || {
        let count = options.with(Vec::len);
        frames.with(|frames| {
            if frames.len() == count && frames.iter().all(|frame| frame.width > 0.0) {
                cx.emit(TabsEvent::Measure(frames.clone()));
            }
        });
    });
    let list = row(nsh_base::tabs())
        .orientation(Some(Axis::Horizontal))
        .accessibility_label(move || Some(label.get()))
        .child(each(
            options,
            |option: &TabOption| option.value.clone(),
            move |option, i| {
                let chosen = move || option.with(|option| option.value == value.get());
                let filled = move || chosen() && moved.with(Option::is_none);
                let this = element_ref();
                // A swipe of the pages may choose a tab that large text pushed out of sight.
                effect(move || {
                    if moved.with(Option::is_some) && chosen() {
                        this.reveal(RevealOptions::default());
                    }
                });
                tab()
                    .group()
                    .element_ref(&this)
                    .on_layout(move |bounds: &Bounds<Points>| {
                        let frame = TabFrame {
                            x: bounds.origin.x.0,
                            width: bounds.size.width.0,
                        };
                        frames.update(|frames| {
                            let i = i.get_untracked();
                            if frames.len() <= i {
                                frames.resize(i + 1, TabFrame::default());
                            }
                            frames[i] = frame;
                        });
                    })
                    .selected(chosen)
                    .on_press(move || cx.emit(TabsEvent::Change(option.get_untracked().value)))
                    .accessibility_label(move || Some(option.get().label))
                    .min_h(px(target()))
                    .min_w(px(target()))
                    .justify_center()
                    .flex_grow(1.0)
                    .flex_shrink_0()
                    .focus_visible(ring)
                    .child(
                        chip(view())
                            .style_with(move |s| if filled() { s.bg(ink) } else { s })
                            .group_active(move |s| {
                                s.style_with(move |s| if filled() { dimmed(s) } else { pressed(s) })
                            })
                            .child(
                                tab_words(move || option.get().label, Kind::Body, filled)
                                    .text_color(move || {
                                        if filled() {
                                            paper()
                                        } else {
                                            Tone::Muted.color()
                                        }
                                    }),
                            ),
                    )
            },
        ));
    scroll().horizontal().scrollbar(false).flex_grow(0.0).child(
        view()
            .flex_row()
            .min_w(relative(1.0))
            .px(px(SPACE.lg))
            // Beside the list: NSH finds no slot of ours among the children of another component.
            .child(view().flex_grow(1.0).child(list).child(moved.place(|slot| {
                slot.absolute()
                    .inset(px(0.0))
                    .justify_center()
                    .pointer_events(PointerEvents::None)
                    .accessibility_elements_hidden(true)
            }))),
    )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TabInkProps {
    /// All of the tabs.
    pub options: Prop<Vec<TabOption>>,
    /// Where each of them stands.
    pub frames: Prop<Vec<TabFrame>>,
}

/// The names of the tabs as they are on ink: what is seen of them is up to the `TabEdge`s around.
#[component]
pub fn TabInk(props: TabInkProps) -> impl IntoElement {
    row(view()).child(each(
        props.options,
        |option: &TabOption| option.value.clone(),
        move |option, i| {
            let width = move || {
                let frame = props.frames.with(|frames| frames.get(i.get()).copied());
                px(frame.unwrap_or_default().width)
            };
            chip(view()).flex_shrink_0().w(width).child(name(
                move || option.get().label,
                Kind::Body,
                Tone::Inverse,
            ))
        },
    ))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TabEdgeProps {
    /// How wide all of the tabs are.
    pub width: Prop<f32>,
    /// It cuts off what is past its right edge; one that is not `end`, what is before its left.
    #[prop(default)]
    pub end: Prop<bool>,
    /// The other edge, or the `TabInk`.
    pub children: Prop<Children>,
}

/// One edge of the ink on the chosen tab, for the app to move. Two of them, one in the other, are as
/// wide as any tab, and their corners stay round: a view that is stretched has neither.
#[component]
pub fn TabEdge(props: TabEdgeProps) -> impl IntoElement {
    let end = props.end;
    view()
        .w(move || px(props.width.get()))
        .overflow_hidden()
        .border_curve(BorderCurve::Continuous)
        .style_with(move |s| {
            if end.get() {
                s.rounded_r(px(RADIUS.control))
            } else {
                s.rounded_l(px(RADIUS.control)).bg(ink)
            }
        })
        .child(props.children)
}

/// One of the app's sections.
#[derive(Clone, Debug, PartialEq, Eq, JsObject)]
pub struct Section {
    /// What it stands for.
    pub value: SharedString,
    pub label: SharedString,
    pub icon: IconName,
    /// Its icon while it is the one shown.
    pub chosen: IconName,
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TabBarProps {
    /// What they are, for a screen reader.
    pub label: Prop<SharedString>,
    /// The one shown.
    pub value: Prop<SharedString>,
    /// All of them.
    pub options: Prop<Vec<Section>>,
    /// The safe area below the tabs.
    pub bottom: Prop<f32>,
}

/// The app's sections, the chosen one filled, along the bottom of the screen. The system's bar has
/// no color of its own to set.
#[component]
pub fn TabBar(props: TabBarProps, cx: Scope<ChoiceEvent>) -> impl IntoElement {
    let value = props.value;
    row(nsh_base::tabs())
        .orientation(Some(Axis::Horizontal))
        .accessibility_label(move || Some(props.label.get()))
        .bg(paper)
        .pb(move || px(props.bottom.get()))
        .child(each(
            props.options,
            |option: &Section| option.value.clone(),
            move |option, _| {
                let chosen = move || option.with(|option| option.value == value.get());
                center(tab())
                    .group()
                    .selected(chosen)
                    .on_press(move || cx.emit(ChoiceEvent::Change(option.get_untracked().value)))
                    .accessibility_label(move || Some(option.get().label))
                    .flex_1()
                    .min_h(px(ROW))
                    .focus_visible(ring)
                    .child(
                        rounded(center(view()), RADIUS.control)
                            .w(px(ROW))
                            .h(px(ICON_MD + SPACE.xs))
                            .style_with(move |s| if chosen() { s.bg(plate) } else { s })
                            .group_active(|s| s.style_with(pressed))
                            .child(glyph(
                                move || {
                                    let option = option.get();
                                    if chosen() { option.chosen } else { option.icon }
                                },
                                IconSize::Md,
                                move || chosen_tone(chosen()),
                            )),
                    )
                    .child(
                        tab_words(move || option.get().label, Kind::Small, chosen)
                            // The longest label still takes one line of a 320pt screen.
                            .max_font_size_multiplier(1.2),
                    )
            },
        ))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct SiteTabsProps {
    /// What they are, for a screen reader.
    pub label: Prop<SharedString>,
    /// The chosen one.
    pub value: Prop<SharedString>,
    /// All of them.
    pub options: Prop<Vec<TabOption>>,
    /// The page's actions, at the right.
    pub children: Prop<Children>,
}

/// The sites as the page's heading: the chosen one is the title, the others wait beside it.
#[component]
pub fn SiteTabs(props: SiteTabsProps, cx: Scope<ChoiceEvent>) -> impl IntoElement {
    let value = props.value;
    row(view())
        .min_h(px(ROW))
        .pl(px(SPACE.md))
        .pr(px(SPACE.sm))
        .child(
            toggle_group()
                .axis(Some(Axis::Horizontal))
                .accessibility_label(props.label)
                .flex_row()
                .flex_1()
                .items_baseline()
                .child(each(
                    props.options,
                    |option: &TabOption| option.value.clone(),
                    move |option, _| {
                        let chosen = move || option.with(|option| option.value == value.get());
                        toggle()
                            .pressed(chosen)
                            .on_change(move |_: &bool| {
                                cx.emit(ChoiceEvent::Change(option.get_untracked().value));
                            })
                            .accessibility_label(move || Some(option.get().label))
                            .min_h(px(target()))
                            .min_w(px(target()))
                            .justify_center()
                            .px(px(SPACE.sm))
                            .active(|s| pressed(rounded(s, RADIUS.control)))
                            .focus_visible(ring)
                            .child(
                                words(move || option.get().label, Kind::Body, Tone::Default)
                                    .text_color(move || chosen_tone(chosen()).color())
                                    .style_with(move |s| {
                                        if chosen() { Kind::Title } else { Kind::Body }.set(s)
                                    })
                                    .max_font_size_multiplier(1.3),
                            )
                    },
                )),
        )
        .child(props.children)
}

fn page_title(title: Prop<SharedString>) -> Text {
    words(title, Kind::Title, Tone::Default)
        .role(AccessibilityRole::Header)
        .accessibility_level(1)
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TitleBarProps {
    /// The name.
    pub title: Prop<SharedString>,
    /// The page's actions, at the right.
    pub children: Prop<Children>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum TitleBarEvent {
    /// Its button goes back; there is none when nothing listens.
    Back,
}

/// What a page is called, between the way back and what can be done with it.
#[component]
pub fn TitleBar(props: TitleBarProps, cx: Scope<TitleBarEvent>) -> impl IntoElement {
    let back = move || cx.has_listeners();
    row(view())
        .min_h(px(ROW))
        .pl(move || px(if back() { SPACE.sm } else { SPACE.lg }))
        .pr(px(SPACE.sm))
        .bg(paper)
        .child(when(back, move || {
            icon_button()
                .icon(IconName::ArrowLeft)
                .label("戻る")
                .on_press(move || cx.emit(TitleBarEvent::Back))
        }))
        .child(page_title(props.title).number_of_lines(1).flex_1())
        .child(props.children)
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TabHeaderProps {
    /// The name.
    pub title: Prop<SharedString>,
}

/// A tab's name; the home page has no system header.
#[component]
pub fn TabHeader(props: TabHeaderProps) -> impl IntoElement {
    row(view())
        .min_h(px(ROW))
        .px(px(SPACE.lg))
        .child(page_title(props.title))
}
