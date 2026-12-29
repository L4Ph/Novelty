import mincho from "../../assets/fonts/GenEiKoburiMin6-R.ttf";
import { platform, token, type TextStyle, type TimingConfig, type ViewStyle } from "nsh";

/** `share` of `front` in `back`, both `#rrggbb`. */
export const mix = (front: string, back: string, share: number): string =>
  `#${[1, 3, 5]
    .map((i) => {
      const [f, b] = [front, back].map((hex) => Number.parseInt(hex.slice(i, i + 2), 16));
      return Math.round(f * share + b * (1 - share))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;

/** How much ink is in what lies between the two colors. */
export const SHARE = { muted: 0.7, border: 0.18, pressed: 0.1 } as const;

const bg = () => token("background");
const fg = () => token("foreground");

/**
 * Two colors, paper and ink, that change places in the dark; the rest is mixed of them. What is on
 * or the main button is ink with paper on it. Red is for what deletes and what failed.
 * The paper is a warm white: more yellow glares on a phone, less is only white.
 */
export const color = {
  bg,
  fg,
  mutedFg: () => mix(fg(), bg(), SHARE.muted),
  border: () => mix(fg(), bg(), SHARE.border),
  pressed: () => mix(fg(), bg(), SHARE.pressed),
  destructive: () => token("destructive"),
};

/** What a text or an icon is written in. */
export const TONES = {
  default: color.fg,
  muted: color.mutedFg,
  inverse: color.bg,
  destructive: color.destructive,
};
export type Tone = keyof typeof TONES;
/** For an icon of nsh-icon, which takes the color of text. */
export const tint = (tone: Tone = "default"): TextStyle => ({ color: TONES[tone]() });

/** Beside small text, and by itself. */
export const iconSize = { sm: 16, md: 24 } as const;

/** Lies between the page and what opens over it. */
export const scrim = "rgba(0, 0, 0, 0.5)";

/** A popup's corner is a control's and the gap between them. */
export const radius = { control: 12, popup: 16, full: 999 } as const;

/** The left and right margin of every page is `page`. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, page: 20, xl: 24, xxl: 32 } as const;

/** `small` beside `body`, `title` for a page or a number, `headline` for a work on its own page. */
export const type = {
  small: { fontSize: 13, lineHeight: 20 },
  body: { fontSize: 16, lineHeight: 24 },
  title: { fontSize: 20, lineHeight: 28, fontWeight: 600 },
  headline: { fontSize: 24, lineHeight: 32, fontWeight: 600 },
  /** The reader's mincho, for what is read as prose. Titles are names, in the sans. */
  prose: { fontFamily: mincho, fontSize: 16, lineHeight: 29 },
} as const satisfies Record<string, TextStyle>;

/** System touch target: iOS 44pt, Android 48dp. */
export const touchTarget = platform.os === "android" ? 48 : 44;

export const motion = { instant: 120, fast: 180, base: 240, easeOut: "ease-out" } as const;
/** A page that moves aside for the next one. */
export const slide: TimingConfig = { duration: 320, easing: [0.2, 0.9, 0.25, 1] };

export const row: ViewStyle = { flexDirection: "row", alignItems: "center" };
export const flex1: ViewStyle = { flex: 1 };
/** Fills the page, its content halfway down. */
export const middle: ViewStyle = { flex: 1, justifyContent: "center" };
/** Leaves the end of a scrolled page clear of the system's bar. */
export const pageEnd: ViewStyle = { paddingBottom: "calc(env(safe-area-inset-bottom) + 32px)" };
export const center: ViewStyle = { alignItems: "center", justifyContent: "center" };

export const screen = (): ViewStyle => ({ flex: 1, backgroundColor: color.bg() });
export const divider = (): ViewStyle => ({
  borderBottomWidth: 1,
  borderBottomColor: color.border(),
});
export const pressed = (): ViewStyle => ({ backgroundColor: color.pressed() });
export const focusRing = (): ViewStyle => ({
  outlineWidth: 2,
  outlineColor: color.fg(),
  outlineOffset: 2,
});

/** The only thing that floats. On a phone it stands on the bottom edge. */
export const popup = (): ViewStyle => ({
  backgroundColor: color.bg(),
  borderWidth: 1,
  borderColor: color.border(),
  borderRadius: radius.popup,
  boxShadow: "0 12px 32px -8px rgba(0, 0, 0, 0.3)",
});
export const bottomPopup = (): ViewStyle => ({
  ...popup(),
  borderBottomLeftRadius: 0,
  borderBottomRightRadius: 0,
  borderBottomWidth: 0,
});

/** The box is for what is written in, or picked from many. */
export const inputShell = (): ViewStyle => ({
  minHeight: touchTarget,
  borderRadius: radius.control,
  borderWidth: 1.5,
  borderColor: color.mutedFg(),
  paddingHorizontal: space.md,
  paddingVertical: space.sm,
});
