//! Where every question of the app is asked: the same on each platform.

use futures_channel::oneshot::{Sender, channel};
use nsh_base::dialog;
use nsh_core::element::Dialog;
use nsh_core::prelude::*;
use std::cell::RefCell;

use crate::button::{Variant, button};
use crate::panel::title;
use crate::state::under_way;
use crate::tokens::{POPUP, RADIUS, SPACE, popup, row, scrim};
use crate::txt::{Kind, Tone, words};

#[derive(Clone, Debug, PartialEq, Eq)]
struct Action {
    id: &'static str,
    label: SharedString,
    variant: Variant,
}

impl Action {
    fn new(id: &'static str, label: impl Into<SharedString>, variant: Variant) -> Self {
        Self {
            id,
            label: label.into(),
            variant,
        }
    }
}

/// The last question, on its way out while it is not `open`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
struct Asked {
    open: bool,
    title: SharedString,
    description: SharedString,
    /// The last is the main one, at the right.
    actions: Vec<Action>,
}

thread_local! {
    /// Who waits for the answer.
    static ANSWER: RefCell<Option<Sender<&'static str>>> = const { RefCell::new(None) };
}

/// Resolves with the action pressed, or `None` when it is left without one.
async fn ask(
    title: SharedString,
    description: SharedString,
    actions: Vec<Action>,
) -> Option<&'static str> {
    let (sender, answer) = channel();
    // One that still waits is left without an answer.
    ANSWER.set(Some(sender));
    global::<Asked>().set(Asked {
        open: true,
        title,
        description,
        actions,
    });
    answer.await.ok()
}

fn close(id: Option<&'static str>) {
    global::<Asked>().update(|asked| asked.open = false);
    if let (Some(sender), Some(id)) = (ANSWER.take(), id) {
        let _ = sender.send(id);
    }
}

/// Something to be sure of.
#[derive(Clone, Debug, PartialEq, Eq, JsObject)]
pub struct Confirm {
    pub title: SharedString,
    pub description: SharedString,
    /// What the button that does it says.
    #[prop(rename = "confirmLabel")]
    pub verb: SharedString,
    /// It deletes.
    #[prop(default)]
    pub destructive: bool,
}

/// What failed.
#[derive(Clone, Debug, PartialEq, Eq, JsObject)]
pub struct Failure {
    pub title: SharedString,
    pub message: SharedString,
    /// For a report.
    pub detail: Option<String>,
}

/// The questions of the app. They show in its `DialogHost`.
#[module]
pub struct Dialogs;

#[module(flat)]
impl Dialogs {
    /// Resolves true when confirmed.
    pub async fn confirm_action(options: Confirm) -> bool {
        let variant = if options.destructive {
            Variant::Destructive
        } else {
            Variant::Primary
        };
        let actions = vec![
            Action::new("cancel", "キャンセル", Variant::Text),
            Action::new("confirm", options.verb, variant),
        ];
        ask(options.title, options.description, actions).await == Some("confirm")
    }

    /// Resolves once it was read.
    pub async fn show_alert(title: SharedString, description: SharedString) {
        ask(
            title,
            description,
            vec![Action::new("ok", "OK", Variant::Primary)],
        )
        .await;
    }

    /// What failed, with the detail to copy for a report.
    pub async fn show_error(error: Failure) {
        let detail = error.detail.unwrap_or_default();
        let mut description = error.message.to_string();
        let mut actions = vec![Action::new("ok", "OK", Variant::Primary)];
        if !detail.is_empty() {
            description.push_str("\n\n");
            description.extend(detail.chars().take(800));
            actions.insert(0, Action::new("copy", "詳細をコピー", Variant::Text));
        }
        if ask(error.title, description.into(), actions).await == Some("copy") {
            // Copying is best effort; the dialog already showed the detail.
            set_clipboard_text(detail).await;
        }
    }
}

/// Something in the middle of the screen, over the page.
fn over_page(role: AccessibilityRole, on_backdrop: impl Fn() + 'static, panel: View) -> Dialog {
    dialog()
        .animation(ModalAnimation::Fade)
        .status_bar_translucent(true)
        .role(role)
        .flex_1()
        .items_center()
        .justify_center()
        .child(
            view()
                .absolute()
                .inset(px(0.0))
                .style_with(scrim)
                .accessibility_elements_hidden(true)
                .on_press(on_backdrop),
        )
        .child(
            popup(panel, RADIUS.sheet)
                .w(relative(0.88))
                .max_w(px(POPUP))
                .max_h(relative(0.8))
                .gap(px(SPACE.md))
                .p(px(SPACE.lg)),
        )
}

/// Shows the questions. The app has one, over its pages.
#[component]
pub fn DialogHost() -> impl IntoElement {
    let asked = global::<Asked>();
    when(
        move || asked.with(|asked| asked.open),
        move || {
            let Asked {
                title: question,
                description,
                actions,
                ..
            } = asked.get_untracked();
            over_page(
                AccessibilityRole::AlertDialog,
                || close(None),
                view()
                    .child(title(question.clone()))
                    .child(scroll().flex_shrink(1.0).child(words(
                        description.clone(),
                        Kind::Body,
                        Tone::Default,
                    )))
                    .child(
                        row(view())
                            .flex_wrap()
                            .justify_end()
                            .gap(px(SPACE.sm))
                            .pt(px(SPACE.sm))
                            .children(actions.into_iter().map(|action| {
                                button()
                                    .label(action.label)
                                    .variant(action.variant)
                                    .on_press(move || close(Some(action.id)))
                            })),
                    ),
            )
            .label(question)
            .accessibility_description(description)
            .on_cancel(|| close(None))
        },
    )
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct BlockingDialogProps {
    /// What is under way; nothing covers the app when it is left out.
    pub label: Prop<Option<SharedString>>,
}

/// Covers the app while its data must not change.
#[component]
pub fn BlockingDialog(props: BlockingDialogProps) -> impl IntoElement {
    let label = move || props.label.get().unwrap_or_else(|| "処理中".into());
    when(
        move || props.label.with(Option::is_some),
        move || {
            over_page(
                AccessibilityRole::Dialog,
                || {},
                view().child(under_way(label)).child(
                    words(
                        "時間がかかることがあります。アプリを閉じずにお待ちください。",
                        Kind::Small,
                        Tone::Muted,
                    )
                    .role(AccessibilityRole::Status)
                    .text_center(),
                ),
            )
            .label(label)
            .close_on_escape(false)
            .close_on_backdrop_press(false)
            .close_on_swipe(false)
        },
    )
}
