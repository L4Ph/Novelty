//! Novelty's design system: what the screens are made of, with its look, its feedback to a finger
//! and what a screen reader says of it inside.
//!
//! The screens are TSX and use it through `tsx/index.ts`, which leaves them only what may differ
//! from one place to another. It knows nothing of the app that uses it.

mod button;
mod card;
mod dialog;
mod field;
mod icon;
mod motion;
mod page;
mod panel;
mod press;
mod row;
mod state;
mod tabs;
mod toast;
mod tokens;
mod txt;

use nsh_core::prelude::*;

#[native_module("novelty-ui/native")]
fn native(registry: &mut Registry) {
    registry.module::<tokens::Tokens>();
    registry.module::<motion::Motion>();
    registry.module::<dialog::Dialogs>();
    registry.module::<toast::Toasts>();
    registry.register::<icon::Icon>();
    registry.register::<txt::Txt>();
    registry.register::<txt::Pill>();
    registry.register::<press::RowButton>();
    registry.register::<button::Button>();
    registry.register::<button::IconButton>();
    registry.register::<button::ReadButton>();
    registry.register::<button::BarAction>();
    registry.register::<row::ListItem>();
    registry.register::<row::Stat>();
    registry.register::<row::SectionHeader>();
    registry.register::<row::ListGroup>();
    registry.register::<row::Entry>();
    registry.register::<row::EntryTitle>();
    registry.register::<page::Inset>();
    registry.register::<row::Notice>();
    registry.register::<row::CheckRow>();
    registry.register::<row::SwitchRow>();
    registry.register::<row::SliderRow>();
    registry.register::<row::RadioRows>();
    registry.register::<field::Field>();
    registry.register::<field::SelectField>();
    registry.register::<field::CheckGroup>();
    registry.register::<field::Frame>();
    registry.register::<tabs::Tabs>();
    registry.register::<tabs::TabInk>();
    registry.register::<tabs::TabEdge>();
    registry.register::<tabs::TabBar>();
    registry.register::<tabs::SiteTabs>();
    registry.register::<tabs::TitleBar>();
    registry.register::<tabs::TabHeader>();
    registry.register::<card::CardHead>();
    registry.register::<panel::Sheet>();
    registry.register::<panel::Disclosure>();
    registry.register::<state::EmptyState>();
    registry.register::<state::Loading>();
    registry.register::<state::ProgressBar>();
    registry.register::<dialog::DialogHost>();
    registry.register::<dialog::BlockingDialog>();
    registry.register::<toast::ToastViewport>();
}
