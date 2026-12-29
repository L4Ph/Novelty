//! What a page is called, and where else one can go from it.

use nsh_base::{tab, toggle, toggle_group};
use nsh_core::geometry::Axis;
use nsh_core::prelude::*;

use crate::button::icon_button;
use crate::icon::{IconName, IconSize, glyph};
use crate::row::ChoiceEvent;
use crate::tokens::{ROW, SPACE, center, divider, ink, line, paper, pressed, ring, row, target};
use crate::txt::{Kind, Tone, words};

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
    /// A `TabLine`, where the app moves it: under pages that a finger drags. Left out, the line is
    /// on the chosen tab.
    pub line: Prop<Option<Slot>>,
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

/// Text tabs that share the width; past it, they scroll.
#[component]
pub fn Tabs(props: TabsProps, cx: Scope<TabsEvent>) -> impl IntoElement {
    let TabsProps {
        label,
        value,
        options,
        line: moved,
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
        .indicator_style(move |s| {
            s.style_with(move |s| {
                if moved.with(Option::is_some) {
                    s
                } else {
                    s.bottom(px(0.0)).h(px(2.0)).bg(ink)
                }
            })
        })
        .child(each(
            options,
            |option: &TabOption| option.value.clone(),
            move |option, i| {
                let chosen = move || option.with(|option| option.value == value.get());
                let this = element_ref();
                // A swipe of the pages may choose a tab that large text pushed out of sight.
                effect(move || {
                    if moved.with(Option::is_some) && chosen() {
                        this.reveal(RevealOptions::default());
                    }
                });
                center(tab())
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
                    .flex_grow(1.0)
                    .flex_shrink_0()
                    .px(px(SPACE.sm))
                    .active(pressed)
                    .focus_visible(ring)
                    .child(tab_words(move || option.get().label, Kind::Body, chosen))
            },
        ));
    divider(scroll())
        .horizontal()
        .scrollbar(false)
        .flex_grow(0.0)
        .child(
            view()
                .flex_row()
                .min_w(relative(1.0))
                .px(px(SPACE.md))
                // Beside the list: NSH finds no slot of ours among the children of another component.
                .child(
                    view()
                        .flex_grow(1.0)
                        .child(list)
                        .child(moved.place(|slot| slot.absolute().left(px(0.0)).bottom(px(0.0)))),
                ),
        )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct TabLineProps {
    /// That of the first tab, in points.
    pub width: Prop<f32>,
}

/// The line under the chosen of the `Tabs`, for the app to move and stretch from the left.
#[component]
pub fn TabLine(props: TabLineProps) -> impl IntoElement {
    view()
        .w(move || px(props.width.get()))
        .h(px(2.0))
        .bg(ink)
        .origin_left()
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

/// How tall the bar is, over the safe area.
pub const TAB_BAR: f32 = 64.0;

/// The app's sections, the chosen one filled, along the bottom of the screen. The system's bar has
/// no color of its own to set.
#[component]
pub fn TabBar(props: TabBarProps, cx: Scope<ChoiceEvent>) -> impl IntoElement {
    let value = props.value;
    row(nsh_base::tabs())
        .orientation(Some(Axis::Horizontal))
        .accessibility_label(move || Some(props.label.get()))
        .border_t_1()
        .border_color(line)
        .bg(paper)
        .pb(move || px(props.bottom.get()))
        .child(each(
            props.options,
            |option: &Section| option.value.clone(),
            move |option, _| {
                let chosen = move || option.with(|option| option.value == value.get());
                center(tab())
                    .selected(chosen)
                    .on_press(move || cx.emit(ChoiceEvent::Change(option.get_untracked().value)))
                    .accessibility_label(move || Some(option.get().label))
                    .flex_1()
                    .gap(px(2.0))
                    .min_h(px(TAB_BAR))
                    .active(pressed)
                    .focus_visible(ring)
                    .child(glyph(
                        move || {
                            let option = option.get();
                            if chosen() { option.chosen } else { option.icon }
                        },
                        IconSize::Md,
                        move || chosen_tone(chosen()),
                    ))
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
        .pl(px(SPACE.page - SPACE.sm))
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
                            .min_h(px(target() + SPACE.sm))
                            .min_w(px(target()))
                            .justify_center()
                            .px(px(SPACE.sm))
                            .active(|s| s.opacity(0.6))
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
    divider(row(view()))
        .min_h(px(ROW))
        .pl(move || px(if back() { SPACE.sm } else { SPACE.page }))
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
        .px(px(SPACE.page))
        .child(page_title(props.title))
}
