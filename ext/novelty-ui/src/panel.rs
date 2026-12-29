//! What opens over the page or in it.

use nsh_base::{SheetElement as BaseSheet, SheetEvent};
use nsh_core::prelude::*;

use crate::button::icon_button;
use crate::icon::{IconName, IconSize, glyph};
use crate::row::{row_text, ruled};
use crate::tokens::{
    RADIUS, ROW, SPACE, bottom_popup, center, foot, inner_ring, muted, paper, pressed, rounded,
    row, scrim, target,
};
use crate::txt::{Kind, Tone, name, words};

/// What opens from the bottom, but for its content: named, no taller than it needs, and gone with a
/// swipe down.
pub fn sheet_of(
    title: Prop<SharedString>,
    open: impl Fn() -> bool + 'static,
    half: impl Fn() -> bool + 'static,
    on_close: impl Fn() + Clone + 'static,
) -> BaseSheet {
    let close = on_close.clone();
    nsh_base::sheet()
        .open(move || Some(open()))
        .on_open_change(move |e: &SheetEvent| {
            if matches!(e, SheetEvent::OpenChange(false, _)) {
                close();
            }
        })
        .close_on_swipe(true)
        .detents(move || {
            if half() {
                vec![SheetDetent::Medium, SheetDetent::Large]
            } else {
                Vec::new()
            }
        })
        .grabber(true)
        .grabber_style(|s| center(s).h(px(SPACE.lg)))
        .grabber_content(
            view()
                .w(px(SPACE.xl))
                .h(px(SPACE.xs))
                .rounded_full()
                .bg(muted),
        )
        .grabber_accessibility_label(move || Some(format!("{}の高さ", title.get()).into()))
        .accessibility_label(move || Some(title.get()))
        .backdrop_style(scrim)
        .popup_style(|s| {
            bottom_popup(s, RADIUS.sheet)
                .mb(px(SPACE.sm))
                .max_h(relative(0.9))
        })
        .child(dynamic(move || {
            let close = on_close.clone();
            row(view())
                .pl(px(SPACE.lg))
                .pr(px(SPACE.sm))
                .child(
                    words(title, Kind::Title, Tone::Default)
                        .role(AccessibilityRole::Header)
                        .accessibility_level(2)
                        .flex_1(),
                )
                .child(
                    icon_button()
                        .icon(IconName::X)
                        .label("閉じる")
                        .on_press(close),
                )
        }))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct SheetProps {
    /// Its name, at its top.
    pub title: Prop<SharedString>,
    /// It is open.
    pub open: Prop<bool>,
    /// Stays below what scrolls, and keeps it clear of the edge of the sheet.
    pub footer: Prop<Option<Slot>>,
    /// What is in it, made on each opening.
    #[prop(lazy)]
    pub children: Prop<Children>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum CloseEvent {
    /// The user is done with it.
    Close,
}

/// What opens from the bottom: named, no taller than it needs, and gone with a swipe down.
#[component]
pub fn Sheet(props: SheetProps, cx: Scope<CloseEvent>) -> impl IntoElement {
    sheet_of(
        props.title,
        move || props.open.get(),
        || false,
        move || cx.emit(CloseEvent::Close),
    )
    .footer(props.footer.place(|slot| slot))
    // It lies over the corners of the sheet.
    .footer_style(|s| {
        rounded(s, RADIUS.sheet)
            .px(px(SPACE.lg))
            .pt(px(SPACE.md))
            .pb(foot)
            .bg(paper)
    })
    .child(props.children)
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct HoldMenuProps {
    /// The name of what is held.
    pub title: Prop<SharedString>,
    /// What is held.
    pub trigger: Prop<Option<Slot>>,
    /// The `MenuItem`s.
    #[prop(lazy)]
    pub children: Prop<Children>,
}

/// A row whose menu a held finger opens, under the name of what was held.
#[component]
pub fn HoldMenu(props: HoldMenuProps) -> impl IntoElement {
    nsh_base::context_menu()
        .popup_style(|s| {
            bottom_popup(s, RADIUS.menu)
                .p(px(SPACE.sm))
                .mb(move || safe_area().bottom.max(px(SPACE.sm)))
        })
        .backdrop_style(scrim)
        .trigger(props.trigger.place(|slot| slot))
        // On the line of the items' own text.
        .child(
            words(props.title, Kind::Small, Tone::Muted)
                .number_of_lines(2)
                .p(px(SPACE.md)),
        )
        .child(props.children)
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct MenuItemProps {
    /// What it does.
    pub label: Prop<SharedString>,
    /// Before its name.
    pub icon: Prop<Option<IconName>>,
    /// It deletes.
    #[prop(default)]
    pub destructive: Prop<bool>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum MenuItemEvent {
    /// It was pressed.
    Select,
}

/// One of the things to do with what is held.
#[component]
pub fn MenuItem(props: MenuItemProps, cx: Scope<MenuItemEvent>) -> impl IntoElement {
    let destructive = props.destructive;
    let tone = move || {
        if destructive.get() {
            Tone::Destructive
        } else {
            Tone::Default
        }
    };
    rounded(row(nsh_base::menu_item()), RADIUS.control)
        .on_select(move || cx.emit(MenuItemEvent::Select))
        .destructive(destructive)
        .accessibility_label(move || Some(props.label.get()))
        .gap(px(SPACE.md))
        .min_h(px(target()))
        .px(px(SPACE.md))
        .focus(pressed)
        .active(pressed)
        .child(dynamic(move || {
            props
                .icon
                .get()
                .map(|before| glyph(move || before, IconSize::Md, tone))
        }))
        .child(words(props.label, Kind::Body, Tone::Default).text_color(move || tone().color()))
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct DisclosureProps {
    /// It is open.
    pub open: Prop<bool>,
    /// What is in it.
    pub children: Prop<Option<Slot>>,
}

/// A part of the page that opens in it; what is in it is kept while it is open.
#[component]
pub fn Disclosure(props: DisclosureProps) -> impl IntoElement {
    nsh_base::collapsible()
        .open(props.open)
        .reveal(true)
        .content(props.children.place(|slot| slot))
}

/// A question and its answer.
#[derive(Clone, Debug, PartialEq, Eq, JsObject)]
pub struct Question {
    pub title: SharedString,
    pub text: SharedString,
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct QuestionsProps {
    /// The questions, each with its answer.
    pub items: Prop<Vec<Question>>,
}

/// Questions that open under a press, one or several at a time.
#[component]
pub fn Questions(props: QuestionsProps) -> impl IntoElement {
    let open = signal(Vec::<SharedString>::new());
    nsh_base::accordion()
        .value(open)
        .on_change(move |value: &Vec<SharedString>| open.set(value.clone()))
        .child(each(
            props.items,
            |item: &Question| item.title.clone(),
            move |item, _| {
                let is_open = move || open.with(|open| open.contains(&item.get().title));
                nsh_base::accordion_item()
                    .child(ruled(view()))
                    .value(move || item.get().title)
                    .child(
                        nsh_base::accordion_header().level(3).child(
                            row(nsh_base::accordion_trigger())
                                .gap(px(SPACE.sm))
                                .min_h(px(ROW))
                                .px(px(SPACE.md))
                                .py(px(SPACE.sm))
                                .active(pressed)
                                .focus_visible(inner_ring)
                                .child(row_text(move || item.get().title, || None))
                                .child(
                                    view()
                                        .rotate(move || deg(if is_open() { 180.0 } else { 0.0 }))
                                        .child(glyph(
                                            || IconName::CaretDown,
                                            IconSize::Sm,
                                            || Tone::Muted,
                                        )),
                                ),
                        ),
                    )
                    .child(
                        nsh_base::accordion_panel()
                            .px(px(SPACE.md))
                            .pb(px(SPACE.md))
                            .child(words(move || item.get().text, Kind::Small, Tone::Muted)),
                    )
            },
        ))
}

/// `name` is for `dialog`, which stands over the page too.
pub fn title(text: impl IntoReactive<SharedString>) -> Text {
    name(text, Kind::Title, Tone::Default)
        .role(AccessibilityRole::Header)
        .accessibility_level(2)
}
