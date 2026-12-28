import mincho from "../../assets/fonts/GenEiKoburiMin6-R.ttf";
import { colorScheme, platform, token, type InputStyle, type TextStyle, type ViewStyle } from "nsh";

/**
 * Semantic color tokens from theme.json (reactive when read in a style binding).
 *
 * The values are the ramps colorbase.app makes of the app icon's #66b9d2 (GMK Noel's Legends);
 * new ones come from them too: https://colorbase.app/ja/tools/generator?color=66b9d2&tab=shade
 */
export const color = {
  bg: () => token("background"),
  fg: () => token("foreground"),
  card: () => token("card"),
  cardFg: () => token("card-foreground"),
  popover: () => token("popover"),
  popoverFg: () => token("popover-foreground"),
  /** The icon's blue, for faces only: as text it is too light. */
  fill: () => token("fill"),
  onFill: () => token("fill-foreground"),
  fillHover: () => token("fill-hover"),
  fillActive: () => token("fill-active"),
  /** The blue that can be read. Android's own dialogs write with this token. */
  primary: () => token("primary"),
  primarySubtle: () => token("primary-subtle"),
  /** The face of the tab one is on. */
  accent: () => token("accent"),
  /** A groove: segments, tracks, tags. */
  muted: () => token("muted"),
  mutedFg: () => token("muted-foreground"),
  destructive: () => token("destructive"),
  onDestructive: () => token("destructive-foreground"),
  destructiveHover: () => token("destructive-hover"),
  destructiveActive: () => token("destructive-active"),
  destructiveSubtle: () => token("destructive-subtle"),
  success: () => token("success"),
  onSuccess: () => token("success-foreground"),
  successSubtle: () => token("success-subtle"),
  warning: () => token("warning"),
  onWarning: () => token("warning-foreground"),
  warningSubtle: () => token("warning-subtle"),
  border: () => token("border"),
  input: () => token("input"),
  /** A switch, checkbox or radio that is off. */
  off: () => token("off"),
  /** What shows a state: how far, which one is chosen. */
  indicator: () => token("indicator"),
  ring: () => token("ring"),
  rowHover: () => token("row-hover"),
  rowPressed: () => token("row-pressed"),
  selected: () => token("selected"),
  selectedFg: () => token("selected-foreground"),
  overlay: () => token("overlay"),
  icon: () => token("icon"),
  iconMuted: () => token("icon-muted"),
  iconPrimary: () => token("icon-primary"),
  iconOnPrimary: () => token("icon-on-primary"),
  iconDestructive: () => token("icon-destructive"),
  iconSuccess: () => token("icon-success"),
  iconWarning: () => token("icon-warning"),
  /** The one dark face of a work's page: the episode to read on from. */
  ink: () => token("ink"),
  onInk: () => token("ink-foreground"),
  inkMuted: () => token("ink-muted"),
  readerBg: () => token("reader-background"),
  readerFg: () => token("reader-foreground"),
  readerRuby: () => token("reader-ruby"),
  readerSelection: () => token("reader-selection"),
};

/** `sm` tags, `md` controls, `lg` cards and sheets. Inside another corner: its radius less the gap. */
export const radius = {
  sm: () => token("radius-sm"),
  md: () => token("radius"),
  lg: () => token("radius-lg"),
  full: () => token("radius-full"),
};

/** 4pt spacing scale. The left and right margin of a page without frames is `page`. */
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, page: 20, xl: 24, xxl: 32 } as const;

/** Typography scale: 12/13/15/17/20/24/28 with matching line heights. */
export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  footnote: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: 600 },
  /** A work or an episode in a row. */
  name: { fontSize: 16, lineHeight: 24, fontWeight: 500 },
  callout: { fontSize: 17, lineHeight: 24 },
  title: { fontSize: 20, lineHeight: 28, fontWeight: 600 },
  headline: { fontSize: 24, lineHeight: 32, fontWeight: 700 },
  display: { fontSize: 28, lineHeight: 36, fontWeight: 700 },
} as const satisfies Record<string, TextStyle>;

/** The reader's mincho, for what is read as prose: the text and the synopsis. Titles are names, in the sans. */
export const prose = {
  fontFamily: mincho,
  fontSize: 16,
  lineHeight: 29,
} as const satisfies TextStyle;

/** The number a row is looked at for. */
export const figure = {
  fontSize: 20,
  lineHeight: 26,
  fontWeight: 600,
  fontVariant: ["tabular-nums"],
} satisfies TextStyle;

/** System touch target: iOS 44pt, Android 48dp. */
export const touchTarget = platform.os === "android" ? 48 : 44;
export const hitSlop = Math.max(0, Math.ceil((touchTarget - 36) / 2));

/** Control sizes: size sets height, padding, text and icon together. */
export const control = {
  sm: { height: 36, paddingX: 12, fontSize: 13, icon: 16, gap: 6 },
  md: { height: touchTarget, paddingX: 16, fontSize: 15, icon: 20, gap: 8 },
  lg: { height: 56, paddingX: 20, fontSize: 17, icon: 20, gap: 8 },
} as const;

export const iconSize = { xs: 14, sm: 16, md: 20, lg: 24 } as const;

/** Motion tokens (Design Guides starting values). */
export const motion = {
  instant: 120,
  fast: 180,
  base: 240,
  slow: 360,
  slower: 500,
  easeIn: "ease-in",
  easeOut: "ease-out",
  easeInOut: "ease-in-out",
  pressSettle: "cubic-bezier(0.22, 1, 0.36, 1)",
  pressScale: 0.97,
  iconPressScale: 0.95,
} as const;

/** The width of an edge that has to be seen (3:1). */
export const EDGE = 1.5;
/** The groove left around the chosen segment. */
export const INSET = 3;

const dark = () => colorScheme() === "dark";
const lit = (top: string, bottom: string) => `linear-gradient(180deg, ${top}, ${bottom})`;

/**
 * How high a surface lies: the ground (`background`), a card on it, and what can be pressed, which
 * has an edge that is seen and light from above. The reader's page is paper and has none of it.
 */
export const finish = {
  card: (): ViewStyle => ({
    backgroundColor: color.card(),
    borderWidth: 1,
    borderColor: color.border(),
    borderRadius: radius.lg(),
    boxShadow: dark() ? "none" : "0 1px 2px rgba(20, 37, 42, 0.06)",
  }),
  /** The main action, one to a screen. */
  primary: (): ViewStyle => ({
    backgroundColor: color.fill(),
    backgroundImage: lit(color.fillHover(), color.fill()),
    borderWidth: EDGE,
    borderColor: color.indicator(),
    boxShadow: dark()
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.35)"
      : "inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 1px 2px rgba(20, 37, 42, 0.14)",
  }),
  /** Any other thing to press. */
  raised: (): ViewStyle => ({
    backgroundColor: color.card(),
    backgroundImage: dark() ? lit(color.selected(), color.muted()) : lit(color.card(), color.bg()),
    borderWidth: EDGE,
    borderColor: color.input(),
    boxShadow: dark()
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.08)"
      : "0 1px 2px rgba(20, 37, 42, 0.08)",
  }),
  destructive: (): ViewStyle => ({
    backgroundColor: color.destructive(),
    borderWidth: EDGE,
    borderColor: color.destructiveActive(),
    boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.25)",
  }),
  /** Under a finger the light goes. */
  pressed: { backgroundImage: "none", boxShadow: "none" } as ViewStyle,
  groove: (): ViewStyle => ({
    backgroundColor: color.muted(),
    boxShadow: dark()
      ? "inset 0 1px 2px rgba(0, 0, 0, 0.35)"
      : "inset 0 1px 2px rgba(20, 37, 42, 0.1)",
  }),
  /** What is chosen, lying in a groove. */
  chosen: (): ViewStyle => ({
    backgroundColor: color.selected(),
    borderColor: color.indicator(),
    boxShadow: dark()
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.08)"
      : "0 1px 2px rgba(20, 37, 42, 0.12)",
  }),
  /** What opens over the page. */
  popup: (): ViewStyle => ({
    backgroundColor: color.popover(),
    borderWidth: 1,
    borderColor: color.border(),
    borderRadius: radius.lg(),
    boxShadow: dark()
      ? "0 18px 40px -12px rgba(0, 0, 0, 0.75)"
      : "0 14px 32px -10px rgba(20, 37, 42, 0.28)",
  }),
};

/** White and `fill` are 2.2:1 apart, so the knob of a switch or slider brings its own edge. */
export const knob: ViewStyle = {
  backgroundColor: "#ffffff",
  borderWidth: EDGE,
  borderColor: "#335d69",
  boxShadow: "0 1px 3px rgba(10, 19, 21, 0.25)",
};

export const row: ViewStyle = { flexDirection: "row", alignItems: "center" };
export const col: ViewStyle = { flexDirection: "column" };
export const flex1: ViewStyle = { flex: 1 };
export const center: ViewStyle = { alignItems: "center", justifyContent: "center" };

export const screen = (): ViewStyle => ({ flex: 1, backgroundColor: color.bg() });
export const divider = (): ViewStyle => ({
  borderBottomWidth: 1,
  borderBottomColor: color.border(),
});
export const dividerTop = (): ViewStyle => ({
  borderTopWidth: 1,
  borderTopColor: color.border(),
});

/**
 * A row of a virtualized list drawn as a card: no view wraps the rows, so the first and the last
 * carry the corners.
 */
export const cardRow = (first: boolean, last: boolean): ViewStyle => ({
  marginHorizontal: space.lg,
  overflow: "hidden",
  backgroundColor: color.card(),
  borderColor: color.border(),
  borderLeftWidth: 1,
  borderRightWidth: 1,
  borderTopWidth: 1,
  borderBottomWidth: last ? 1 : 0,
  borderTopLeftRadius: first ? radius.lg() : 0,
  borderTopRightRadius: first ? radius.lg() : 0,
  borderBottomLeftRadius: last ? radius.lg() : 0,
  borderBottomRightRadius: last ? radius.lg() : 0,
});

export const focusRing = (): ViewStyle => ({
  outlineWidth: 2,
  outlineColor: color.ring(),
  outlineOffset: 2,
});

/** Tinted/ghost wash strength: rest 10%, hover 20%, pressed 40%. */
export const wash = (hex: string, strength: number): string => {
  const s = hex.replace("#", "");
  if (s.length < 6) return hex;
  const a = Math.round(strength * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${s.slice(0, 6)}${a}`;
};

export const popupSurface = (): ViewStyle => ({
  ...finish.popup(),
  minWidth: 192,
  padding: space.xs,
  // On a phone or a tablet it is a sheet standing on the bottom edge of the screen.
  ...(platform.os === "android" || platform.os === "ios"
    ? {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderBottomWidth: 0,
        paddingBottom: "calc(4px + env(safe-area-inset-bottom))",
      }
    : {}),
});

export const menuItem = (): ViewStyle => ({
  ...row,
  gap: space.sm,
  minHeight: touchTarget,
  borderRadius: radius.lg() - space.xs,
  paddingHorizontal: space.md,
  paddingVertical: space.sm,
});

export const inputShell = (): ViewStyle => ({
  minHeight: touchTarget,
  borderRadius: radius.md(),
  borderWidth: EDGE,
  borderColor: color.input(),
  backgroundColor: color.card(),
  paddingHorizontal: space.md,
  paddingVertical: space.sm,
});

export const inputBox = (): InputStyle => ({
  ...inputShell(),
  ...type.body,
  color: color.fg(),
  placeholderColor: color.mutedFg(),
  caretColor: color.primary(),
});
