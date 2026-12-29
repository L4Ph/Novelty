//! Sizes, colors and the styles made of them, in one place for Rust and TSX.
//!
//! The colors are in the app's `theme.json`: paper and ink, that change places in the dark, and
//! what is mixed of them. What is on or the main button is ink with paper on it. Red is for what
//! deletes and what failed. The paper is a warm white: more yellow glares on a phone, less is only
//! white. `theme.test.ts` holds the mixes to the two.

use nsh_base::theme;
use nsh_core::Color;
use nsh_core::platform::Os;
use nsh_core::prelude::*;

use crate::icon::IconName;
use nsh_core::element::StyleRefinement;

/// Between things.
#[derive(Clone, Copy, Debug, PartialEq, JsObject)]
pub struct Space {
    pub xs: f32,
    pub sm: f32,
    pub md: f32,
    pub lg: f32,
    /// The left and right margin of every page.
    pub page: f32,
    pub xl: f32,
    pub xxl: f32,
}

pub const SPACE: Space = Space {
    xs: 4.0,
    sm: 8.0,
    md: 12.0,
    lg: 16.0,
    page: 20.0,
    xl: 24.0,
    xxl: 32.0,
};

/// Corners.
#[derive(Clone, Copy, Debug, PartialEq, JsObject)]
pub struct Radius {
    pub control: f32,
    /// A control's and the gap between them.
    pub popup: f32,
}

pub const RADIUS: Radius = Radius {
    control: 12.0,
    popup: 16.0,
};

/// How long a change takes, in ms.
#[derive(Clone, Copy, Debug, PartialEq, JsObject)]
pub struct Duration {
    pub instant: f32,
    pub fast: f32,
}

pub const DURATION: Duration = Duration {
    instant: 120.0,
    fast: 180.0,
};

/// The least height of a row and of a bar.
pub const ROW: f32 = 56.0;
/// An icon beside small text, and one by itself.
pub const ICON_SM: f32 = 16.0;
pub const ICON_MD: f32 = 24.0;
/// The line around what is pressed or written in.
pub const EDGE: f32 = 1.5;

/// The system's room for a finger: 44pt on iOS, 48dp on Android.
pub fn target() -> f32 {
    if os() == Os::Android { 48.0 } else { 44.0 }
}

pub fn paper() -> AdaptiveColor {
    theme().background
}
pub fn ink() -> AdaptiveColor {
    theme().foreground
}
pub fn muted() -> AdaptiveColor {
    theme().muted_foreground
}
pub fn line() -> AdaptiveColor {
    theme().border
}
pub fn wash() -> AdaptiveColor {
    theme().accent
}
pub fn red() -> AdaptiveColor {
    theme().destructive
}
/// The family of what is read as prose. The app ships it, as it does the sans.
pub fn serif() -> SharedString {
    theme().font("font-serif").unwrap_or_default().into()
}
/// Lies between the page and what opens over it.
pub fn scrim(s: StyleRefinement) -> StyleRefinement {
    s.bg(hsla(0.0, 0.0, 0.0, 0.5))
}

/// How what is under a finger shows it.
pub fn pressed(s: StyleRefinement) -> StyleRefinement {
    s.bg(wash)
}
/// The same on what is filled with ink.
pub fn dimmed(s: StyleRefinement) -> StyleRefinement {
    s.opacity(0.8)
}
pub fn faded(s: StyleRefinement) -> StyleRefinement {
    s.opacity(0.4)
}
pub fn ring(s: StyleRefinement) -> StyleRefinement {
    s.outline(px(2.0))
        .outline_color(ink)
        .outline_offset(px(2.0))
}

pub fn row<S: Styled>(s: S) -> S {
    s.flex_row().items_center()
}
pub fn center<S: Styled>(s: S) -> S {
    s.items_center().justify_center()
}
pub fn divider<S: Styled>(s: S) -> S {
    s.border_b_1().border_color(line)
}

const SHADOW: BoxShadow = BoxShadow {
    offset_x: px(0.0),
    offset_y: px(12.0),
    blur: px(32.0),
    spread: px(-8.0),
    color: Color::rgba(0, 0, 0, 77),
    inset: false,
};

/// The only thing that floats.
pub fn popup<S: Styled>(s: S) -> S {
    s.bg(paper)
        .border_1()
        .border_color(line)
        .rounded(px(RADIUS.popup))
        .shadow([SHADOW])
}
/// On a phone it stands on the bottom edge.
pub fn bottom_popup<S: Styled>(s: S) -> S {
    popup(s).rounded_b(px(0.0)).border_b(px(0.0))
}
/// The box is for what is written in, or picked from many.
pub fn shell<S: Styled>(s: S) -> S {
    s.min_h(px(target()))
        .rounded(px(RADIUS.control))
        .border(px(EDGE))
        .border_color(muted)
        .px(px(SPACE.md))
        .py(px(SPACE.sm))
}

/// The sizes, for what the screens lay out themselves.
#[module]
pub struct Tokens;

#[module(flat)]
impl Tokens {
    /// The least height of a row and of a bar.
    pub const ROW: f32 = ROW;

    /// Between things. The left and right margin of every page is `page`.
    #[must_use]
    pub const fn space() -> Space {
        SPACE
    }

    /// Corners.
    #[must_use]
    pub const fn radius() -> Radius {
        RADIUS
    }

    /// How long a change takes, in ms.
    #[must_use]
    pub const fn duration() -> Duration {
        DURATION
    }

    /// The icons there are.
    #[must_use]
    pub fn icon_names() -> Vec<IconName> {
        IconName::ALL.to_vec()
    }

    /// Under what floats, as CSS writes it.
    #[must_use]
    pub fn shadow() -> String {
        format!(
            "{}px {}px {}px {}px rgba(0, 0, 0, 0.3)",
            SHADOW.offset_x.0, SHADOW.offset_y.0, SHADOW.blur.0, SHADOW.spread.0
        )
    }
}
