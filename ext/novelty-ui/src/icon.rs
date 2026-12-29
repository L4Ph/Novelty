//! The icons the app uses, all of one set. One it does not name here is in neither the app nor
//! the types of the screens.

use nsh_core::element::ImageSrc;
use nsh_core::prelude::*;
use nsh_icon_phosphor::{Icon as Drawing, Phosphor, icon as drawn};

use crate::tokens::{ICON_MD, ICON_SM};
use crate::txt::Tone;

macro_rules! icons {
    ($first:ident, $($name:ident),+ $(,)?) => {
        /// An icon of Phosphor, by its name there.
        #[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
        pub enum IconName {
            #[default] // What a prop holds before it is set.
            $first,
            $($name,)+
        }

        impl IconName {
            pub const ALL: &[Self] = &[Self::$first, $(Self::$name,)+];

            const fn drawing(self) -> Drawing {
                match self {
                    Self::$first => Phosphor::$first,
                    $(Self::$name => Phosphor::$name,)+
                }
            }
        }
    };
}

icons! {
    ArrowLeft,
    ArrowSquareOut,
    ArrowsClockwise,
    BookOpen,
    Books,
    BooksFill,
    CaretDown,
    CaretRight,
    Check,
    ClockCounterClockwise,
    ClockCounterClockwiseFill,
    CloudSlash,
    Compass,
    CompassFill,
    Copy,
    Database,
    DotsThreeCircle,
    DotsThreeCircleFill,
    DownloadSimple,
    GearSix,
    Heart,
    HeartFill,
    Info,
    MagnifyingGlass,
    SlidersHorizontal,
    Sun,
    Trash,
    WarningCircle,
    X,
}

/// How large it is.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PropEnum)]
pub enum IconSize {
    /// Beside small text.
    Sm,
    /// By itself.
    #[default]
    Md,
}

/// An icon inside a component, which says itself what it means.
pub fn glyph(
    name: impl Fn() -> IconName + 'static,
    size: IconSize,
    tone: impl Fn() -> Tone + 'static,
) -> impl IntoElement {
    drawn(move || -> ImageSrc { name().drawing().src() })
        .size(px(match size {
            IconSize::Sm => ICON_SM,
            IconSize::Md => ICON_MD,
        }))
        .text_color(move || tone().color())
}

#[derive(Clone, Debug, PartialEq, Props)]
pub struct IconProps {
    /// Which one.
    pub name: Prop<IconName>,
    /// How large it is.
    #[prop(default)]
    pub size: Prop<IconSize>,
    /// What it is drawn in.
    #[prop(default)]
    pub tone: Prop<Tone>,
    /// What a screen reader says, for one that stands alone and means something.
    pub label: Prop<Option<SharedString>>,
}

/// An icon of the app's.
#[component]
pub fn Icon(props: IconProps) -> impl IntoElement {
    view()
        .accessibility_elements_hidden(move || props.label.with(Option::is_none))
        .label(move || props.label.get().unwrap_or_default())
        .child(dynamic(move || {
            glyph(
                move || props.name.get(),
                props.size.get(),
                move || props.tone.get(),
            )
        }))
}
