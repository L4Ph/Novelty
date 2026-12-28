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
  secondary: () => token("secondary"),
  onSecondary: () => token("secondary-foreground"),
  secondaryHover: () => token("secondary-hover"),
  secondaryActive: () => token("secondary-active"),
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
  readerBg: () => token("reader-background"),
  readerFg: () => token("reader-foreground"),
  readerRuby: () => token("reader-ruby"),
  readerSelection: () => token("reader-selection"),
};

export const radius = {
  sm: () => token("radius-sm"),
  md: () => token("radius"),
  lg: () => token("radius-lg"),
  full: () => token("radius-full"),
};

/** 4pt spacing scale. */
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Typography scale: 12/13/15/17/20/24/28 with matching line heights. */
export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  footnote: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: 600 },
  callout: { fontSize: 17, lineHeight: 24 },
  title: { fontSize: 20, lineHeight: 28, fontWeight: 600 },
  headline: { fontSize: 24, lineHeight: 32, fontWeight: 700 },
  display: { fontSize: 28, lineHeight: 36, fontWeight: 700 },
} as const satisfies Record<string, TextStyle>;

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

export const shadow = {
  popover: () =>
    colorScheme() === "dark"
      ? "0 4px 16px rgba(0, 0, 0, 0.45)"
      : "0 4px 16px rgba(20, 37, 42, 0.12)",
  dialog: () =>
    colorScheme() === "dark"
      ? "0 12px 32px rgba(0, 0, 0, 0.55)"
      : "0 12px 32px rgba(20, 37, 42, 0.18)",
};

/** White and `fill` are 2.2:1 apart, so the knob of a switch or slider brings its own edge. */
export const knob: ViewStyle = {
  backgroundColor: "#ffffff",
  borderWidth: 1.5,
  borderColor: "#335d69",
};

export const row: ViewStyle = { flexDirection: "row", alignItems: "center" };
export const rowTop: ViewStyle = { flexDirection: "row", alignItems: "flex-start" };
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
  minWidth: 192,
  borderRadius: radius.md(),
  borderWidth: 1,
  borderColor: color.border(),
  backgroundColor: color.popover(),
  padding: space.xs,
  boxShadow: shadow.popover(),
});

export const menuItem = (): ViewStyle => ({
  ...row,
  gap: space.sm,
  minHeight: touchTarget,
  borderRadius: radius.sm(),
  paddingHorizontal: space.md,
  paddingVertical: space.sm,
});

export const inputShell = (): ViewStyle => ({
  minHeight: touchTarget,
  borderRadius: radius.md(),
  borderWidth: 1,
  borderColor: color.input(),
  backgroundColor: color.bg(),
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
