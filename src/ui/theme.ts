import { token, type InputStyle, type TextStyle, type ViewStyle } from "nsh";

/** Semantic color tokens from theme.json (reactive when read in a style binding). */
export const color = {
  bg: () => token("background"),
  fg: () => token("foreground"),
  card: () => token("card"),
  cardFg: () => token("card-foreground"),
  popover: () => token("popover"),
  popoverFg: () => token("popover-foreground"),
  primary: () => token("primary"),
  onPrimary: () => token("primary-foreground"),
  secondary: () => token("secondary"),
  onSecondary: () => token("secondary-foreground"),
  muted: () => token("muted"),
  mutedFg: () => token("muted-foreground"),
  accent: () => token("accent"),
  onAccent: () => token("accent-foreground"),
  destructive: () => token("destructive"),
  onDestructive: () => token("destructive-foreground"),
  border: () => token("border"),
  input: () => token("input"),
  ring: () => token("ring"),
  success: () => token("success"),
  warning: () => token("warning"),
};

export const radius = {
  sm: () => token("radius-sm"),
  md: () => token("radius"),
  lg: () => token("radius-lg"),
};

export function alpha(hex: string, a: number): string {
  const s = hex.replace("#", "");
  if (s.length < 6) return hex;
  const r = parseInt(s.slice(0, 2), 16);
  const g = parseInt(s.slice(2, 4), 16);
  const b = parseInt(s.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export const row: ViewStyle = { flexDirection: "row", alignItems: "center" };
export const rowTop: ViewStyle = { flexDirection: "row", alignItems: "flex-start" };
export const col: ViewStyle = { flexDirection: "column" };
export const flex1: ViewStyle = { flex: 1 };
export const center: ViewStyle = { alignItems: "center", justifyContent: "center" };

export const screen = (): ViewStyle => ({ flex: 1, backgroundColor: color.bg() });
export const divider = (): ViewStyle => ({ borderBottomWidth: 1, borderBottomColor: color.border() });
export const dividerTop = (): ViewStyle => ({ borderTopWidth: 1, borderTopColor: color.border() });
export const press: ViewStyle = { opacity: 0.7 };
export const rowPress = (): ViewStyle => ({ backgroundColor: color.muted() });
export const focusRing = (): ViewStyle => ({ outlineWidth: 2, outlineColor: color.ring(), outlineOffset: 2 });
export const popupSurface = (): ViewStyle => ({
  minWidth: 192,
  borderRadius: radius.md(),
  borderWidth: 1,
  borderColor: color.border(),
  backgroundColor: color.popover(),
  padding: 4,
  boxShadow: [{ x: 0, y: 6, blur: 18, color: "rgba(0, 0, 0, 0.18)" }],
});
export const menuItem = (): ViewStyle => ({
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  borderRadius: radius.sm(),
  paddingHorizontal: 12,
  paddingVertical: 8,
});
export const inputShell = (): ViewStyle => ({
  minHeight: 44,
  borderRadius: radius.md(),
  borderWidth: 1,
  borderColor: color.input(),
  backgroundColor: color.bg(),
  paddingHorizontal: 12,
  paddingVertical: 8,
});

export const inputBox = (): InputStyle => ({
  ...inputShell(),
  fontSize: 16,
  color: color.fg(),
  placeholderColor: color.mutedFg(),
  caretColor: color.primary(),
});
