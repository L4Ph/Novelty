//! What the app says in passing.

use nsh_base::{
    Anchor, ToastManager, ToastMotion, ToastOptions, ToastTransitionStatus, toast as notice,
    toast_stack,
};
use nsh_core::prelude::*;
use nsh_core::time::now;
use std::cell::RefCell;
use std::time::Duration;

use crate::tabs::TAB_BAR;
use crate::tokens::{DURATION, SPACE, popup};
use crate::txt::{Kind, Tone, words};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
pub enum ToastTone {
    #[default]
    Info,
    /// It stays a bit longer, and a screen reader breaks in with it.
    Error,
}

/// One that is on the screen: its number, what it says and how far in or out it is.
type Shown = (u64, SharedString, ToastTone, ToastTransitionStatus);

struct Notices {
    said: u64,
    manager: ToastManager<u64, (SharedString, ToastTone)>,
}

thread_local! {
    static NOTICES: RefCell<Notices> = RefCell::new(Notices {
        said: 0,
        manager: ToastManager::new(ToastMotion::sonner()),
    });
}

/// Changes the notices, and shows them when `how` says that something is another.
fn change(how: impl FnOnce(&mut Notices) -> bool) {
    let shown = NOTICES.with_borrow_mut(|notices| {
        how(notices).then(|| {
            notices
                .manager
                .visible(4)
                .map(|(id, (text, tone), status)| (*id, text.clone(), *tone, status))
                .collect::<Vec<Shown>>()
        })
    });
    if let Some(shown) = shown {
        global::<Vec<Shown>>().set(shown);
    }
}

/// What the app says in passing. It shows in its `ToastViewport`.
#[module]
pub struct Toasts;

#[module(flat)]
impl Toasts {
    /// Shows a message for a moment.
    // A call from JS runs outside the reactive runtime: a task of the core shows it, in order.
    pub fn toast(message: SharedString, tone: Option<ToastTone>, cx: CallCx) {
        let tone = tone.unwrap_or_default();
        cx.start(async move {
            change(|notices| {
                notices.said += 1;
                let stays = Duration::from_millis(match tone {
                    ToastTone::Info => 3200,
                    ToastTone::Error => 4500,
                });
                let options = ToastOptions::timeout(Some(stays));
                notices
                    .manager
                    .push(notices.said, (message, tone), options, now());
                true
            });
        });
    }
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct ToastViewportProps {
    /// The `TabBar` is on the screen: they stand over it.
    pub over_tabs: Prop<bool>,
}

/// Shows what the app says in passing. The app has one, over everything else.
#[component]
pub fn ToastViewport(props: ToastViewportProps) -> impl IntoElement {
    let paused = stored(false);
    drop(set_interval(Duration::from_millis(250), move || {
        change(|notices| notices.manager.advance(now(), paused.get()).changed);
    }));
    let above = move || SPACE.lg + if props.over_tabs.get() { TAB_BAR } else { 0.0 };
    overlay()
        .pointer_events(PointerEvents::BoxNone)
        .left(px(0.0))
        .right(px(0.0))
        .bottom(px(0.0))
        .items_center()
        .px(px(SPACE.page))
        .pb(move || safe_area().bottom + px(above()))
        .child(
            toast_stack()
                .placement(Anchor::BottomCenter)
                .w_full()
                .max_w(px(480.0))
                .on_expanded_change(move |expanded: &bool| {
                    paused.replace(*expanded);
                })
                .child(each(
                    global::<Vec<Shown>>(),
                    |(id, ..): &Shown| *id,
                    move |entry, _| {
                        let (id, text, tone, _) = entry.get_untracked();
                        let here =
                            move || entry.with(|entry| entry.3 == ToastTransitionStatus::Present);
                        let failed = tone == ToastTone::Error;
                        popup(notice())
                            .transition_status(move || entry.get().3)
                            .role(Some(if failed {
                                AccessibilityRole::Alert
                            } else {
                                AccessibilityRole::Status
                            }))
                            .accessibility_label(Some(text.clone()))
                            .on_dismiss_request(move || {
                                change(|notices| notices.manager.dismiss(&id, now()));
                            })
                            .px(px(SPACE.lg))
                            .py(px(SPACE.md))
                            .opacity(move || f32::from(here()))
                            .translate_y(move || px(if here() { 0.0 } else { SPACE.sm }))
                            .transition_opacity()
                            .transition_transform()
                            .duration(move || if reduce_motion() { 0.0 } else { DURATION.fast })
                            .ease_out()
                            .child(words(
                                text,
                                Kind::Body,
                                if failed {
                                    Tone::Destructive
                                } else {
                                    Tone::Default
                                },
                            ))
                    },
                )),
        )
}
