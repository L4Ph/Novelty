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
use std::f32::consts::GOLDEN_RATIO;

use crate::icon::IconName;
use nsh_core::element::StyleRefinement;

/// √φ, from a size to the one halfway to the next.
const HALF: f32 = 1.272_019_6;

/// Every size is 8 × φⁿ, rounded: 5, 8, 13, 21, 34, 55, and for text those halfway between. Two that
/// follow each other add up to the next, so the corner around another, which is that one's and the
/// gap between them, is one of these sizes too: of all ratios, only the golden one does that.
/// `halves` are counted from 5, two to each size.
const fn step(halves: u32) -> f32 {
    let mut size = 8.0 / (HALF * HALF);
    let mut i = 0;
    while i < halves {
        size *= HALF;
        i += 1;
    }
    whole(size)
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_precision_loss,
    clippy::cast_sign_loss,
    reason = "a size is a few hundred points at most, and `round` is not for a const"
)]
const fn whole(size: f32) -> f32 {
    (size + 0.5) as u32 as f32
}

/// Between things.
#[derive(Clone, Copy, Debug, PartialEq, JsObject)]
pub struct Space {
    /// From a line of text to the next.
    pub xs: f32,
    /// In a control.
    pub sm: f32,
    /// From the edge of a surface to what is on it.
    pub md: f32,
    /// The left and right margin of every page.
    pub lg: f32,
    /// From what belongs together to the next.
    pub xl: f32,
}

pub const SPACE: Space = Space {
    xs: step(0),
    sm: step(2),
    md: step(4),
    lg: step(6),
    xl: step(8),
};

/// Corners.
pub struct Radius {
    /// A box to check.
    pub check: f32,
    /// What is pressed or written in, and a surface.
    pub control: f32,
    /// Controls lie in it, `SPACE.sm` from its edge.
    pub menu: f32,
    /// Controls lie in it, a page's margin from its edge.
    pub sheet: f32,
}

pub const RADIUS: Radius = Radius {
    check: SPACE.xs,
    control: SPACE.md,
    menu: SPACE.md + SPACE.sm,
    sheet: SPACE.md + SPACE.lg,
};

/// Text, and the lines it is set on: φ times its size where it is read, √φ where it is a title.
pub const SMALL: (f32, f32) = (step(4), step(6));
pub const BODY: (f32, f32) = (step(5), whole(step(5) * GOLDEN_RATIO));
pub const TITLE: (f32, f32) = (step(6), step(7));
pub const HEADLINE: (f32, f32) = (step(7), step(8));

/// A page as a card among others.
#[derive(Clone, Copy, Debug, PartialEq, JsObject)]
pub struct Card {
    /// How large it is, of the page: half a step smaller. What is on it is set half a step larger, and
    /// looks as large as elsewhere.
    pub scale: f32,
    /// The height of its head, which looks like a `ROW`.
    pub head: f32,
    /// Its corner and the margin of its head, which look like `RADIUS.menu` and `SPACE.lg`.
    pub edge: f32,
}

pub const CARD: Card = Card {
    scale: 1.0 / HALF,
    head: step(11),
    edge: step(7),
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
pub const ROW: f32 = step(10);
/// An icon beside small text, and one by itself.
pub const ICON_SM: f32 = step(5);
pub const ICON_MD: f32 = step(6);
/// The most a popup over the page is wide.
pub const POPUP: f32 = step(18);
/// The line around what is on or off.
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
/// Under what is to be pressed or written in.
pub fn plate() -> AdaptiveColor {
    theme().card
}
/// Under a finger.
pub fn wash() -> AdaptiveColor {
    theme().accent
}
pub fn red() -> AdaptiveColor {
    theme().destructive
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
/// The same on a row: outside of it, its surface would cut it off.
pub fn inner_ring(s: StyleRefinement) -> StyleRefinement {
    ring(s).outline_offset(px(-2.0))
}

pub fn row<S: Styled>(s: S) -> S {
    s.flex_row().items_center()
}
pub fn center<S: Styled>(s: S) -> S {
    s.items_center().justify_center()
}
pub fn rounded<S: Styled>(s: S, radius: f32) -> S {
    s.rounded(px(radius)).border_curve(BorderCurve::Continuous)
}
/// What is pressed or written in, and what tells something first. Its content is `SPACE.md` from its
/// edge: a page's margin and that add up to `SPACE.xl`.
pub fn surface<S: Styled>(s: S) -> S {
    rounded(s, RADIUS.control).bg(plate)
}

const SHADOW: BoxShadow = BoxShadow {
    offset_x: px(0.0),
    offset_y: px(SPACE.md),
    blur: px(SPACE.xl),
    spread: px(-SPACE.sm),
    color: Color::rgba(0, 0, 0, 77),
    inset: false,
};

/// Floats over the dimmed page.
pub fn popup<S: Styled>(s: S, radius: f32) -> S {
    rounded(s, radius).bg(paper).shadow([SHADOW])
}
/// From the bottom, a little in from the edges of the screen.
pub fn bottom_popup<S: Styled>(s: S, radius: f32) -> S {
    popup(s, radius).left(px(SPACE.sm)).right(px(SPACE.sm))
}
/// Under what stands at the end of a sheet: as far from its edge as from the sides, and clear of the
/// system's bar, which the sheet lies over.
pub fn foot() -> Points {
    px(SPACE.lg).max(safe_area().bottom - px(SPACE.sm))
}
/// Floats over a page that is not dimmed: paper on paper, so its edge is drawn.
pub fn note<S: Styled>(s: S) -> S {
    popup(s, RADIUS.control).border_1().border_color(line)
}

/// The sizes, for what the screens lay out themselves.
#[module]
pub struct Tokens;

#[module(flat)]
impl Tokens {
    /// The least height of a row and of a bar.
    pub const ROW: f32 = ROW;

    /// Between things. The left and right margin of every page is `lg`.
    #[must_use]
    pub const fn space() -> Space {
        SPACE
    }

    /// A page as a card among others.
    #[must_use]
    pub const fn card() -> Card {
        CARD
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

#[cfg(test)]
mod tests {
    use super::{BODY, CARD, HEADLINE, RADIUS, ROW, SMALL, SPACE, TITLE};

    /// Whole numbers, for clippy lets no two floats be compared.
    #[expect(clippy::cast_possible_truncation, reason = "they are whole already")]
    fn whole<const N: usize>(sizes: [f32; N]) -> [i32; N] {
        sizes.map(|size| size as i32)
    }

    #[test]
    fn sizes_that_follow_each_other_add_up_to_the_next() {
        let sizes = whole([SPACE.xs, SPACE.sm, SPACE.md, SPACE.lg, SPACE.xl, ROW]);
        assert_eq!(sizes, [5, 8, 13, 21, 34, 55]);
        assert!(sizes.windows(3).all(|s| s[0] + s[1] == s[2]));
        let corners = whole([RADIUS.check, RADIUS.control, RADIUS.menu, RADIUS.sheet]);
        assert!(corners.iter().all(|corner| sizes.contains(corner)));
        let text = [SMALL, BODY, TITLE, HEADLINE].map(|text| whole(text.into()));
        assert_eq!(text, [[13, 21], [16, 26], [21, 27], [27, 34]]);
    }

    #[test]
    fn a_card_looks_like_what_is_elsewhere() {
        let seen = |size: f32| (size * CARD.scale).round();
        assert_eq!(
            whole([seen(CARD.head), seen(CARD.edge), seen(CARD.edge)]),
            whole([ROW, RADIUS.menu, SPACE.lg])
        );
        // Its name is a `Title` that looks like `Body`, and a note a `Body` that looks like `Small`.
        assert_eq!(whole([seen(TITLE.0), seen(BODY.0)]), [17, 13]);
    }

    #[test]
    fn no_component_has_a_size_of_its_own() {
        let own: Vec<String> = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/src"))
            .unwrap()
            .flat_map(|file| {
                let source = std::fs::read_to_string(file.unwrap().path()).unwrap();
                source
                    .split("px(")
                    .skip(1)
                    .filter_map(|after| after.split(')').next()?.parse::<f32>().ok())
                    // Lines, and nothing at all.
                    .filter(|size| size.abs() > 2.0)
                    .map(|size| size.to_string())
                    .collect::<Vec<_>>()
            })
            .collect();
        assert_eq!(own, Vec::<String>::new());
    }
}
