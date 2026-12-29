//! A row to press that a finger also drags along.

use nsh_core::{TouchEvent, TouchPhase, prelude::*};

use crate::tokens::{faded, inner_ring, pressed, target};

#[derive(Clone, Debug, PartialEq, Props)]
pub struct RowButtonProps {
    /// What a screen reader says of all that is in it.
    pub label: Prop<SharedString>,
    /// Leaves the app.
    #[prop(default)]
    pub link: Prop<bool>,
    /// It cannot be done now.
    #[prop(default)]
    pub disabled: Prop<bool>,
    /// Shows nothing under a finger: it lies on what is not its own.
    #[prop(default)]
    pub quiet: Prop<bool>,
    /// What is in the row.
    pub children: Prop<Children>,
}

#[derive(Clone, Debug, PartialEq, Eq, Event)]
pub enum RowButtonEvent {
    /// It was pressed, and not swiped along.
    Press,
}

/// `view`, pressed by a finger that stays: Android calls it a press wherever the finger leaves the
/// view.
pub fn tapped(view: View, on_press: impl Fn() + 'static) -> View {
    let from = stored(None::<Point<Points>>);
    view.on_touch(move |e: &TouchEvent| {
        if e.phase == TouchPhase::Start {
            from.with(|from| *from = e.points.first().map(|finger| finger.page));
        }
    })
    .on_press(move |e: &PressEvent| {
        let swiped = from.with(|from| {
            from.is_some_and(|from| {
                let (x, y) = (e.page_position.x - from.x, e.page_position.y - from.y);
                x.0.hypot(y.0) > target() / 2.0
            })
        });
        // A key or a screen reader presses without a finger: 0 clicks.
        if e.clicks == 0 || !swiped {
            on_press();
        }
    })
}

/// A row to press. A swipe along it is none.
#[component]
pub fn RowButton(props: RowButtonProps, cx: Scope<RowButtonEvent>) -> impl IntoElement {
    tapped(view(), move || cx.emit(RowButtonEvent::Press))
        .role(move || {
            if props.link.get() {
                AccessibilityRole::Link
            } else {
                AccessibilityRole::Button
            }
        })
        .label(props.label)
        .disabled(props.disabled)
        .active(move |s| s.style_with(move |s| if props.quiet.get() { s } else { pressed(s) }))
        .focus_visible(inner_ring)
        .disabled_style(faded)
        .child(props.children)
}
