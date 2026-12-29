//! What the screens lay their own views out with: the sizes and colors of the components.

import { token, type ViewStyle } from "nsh";
import * as native from "novelty-ui/native";

export { projected, restAfter, ROW, turnedTo, yielding } from "novelty-ui/native";

export const space = native.space();
export const duration = native.duration();
export const CARD = native.card();
/** After a press, which has no speed to go on with: nothing swings past. */
export const PRESSED = native.pressedSpring();
/** After a throw: one that stops dead feels broken. */
export const THROWN = native.thrownSpring();
const shadow = native.shadow();

/** Read where they are used: they change places in the dark. */
export const color = {
  bg: () => token("background"),
  fg: () => token("foreground"),
  border: () => token("border"),
  /** What lies behind, and what is under a finger. */
  pressed: () => token("accent"),
};

export const row = { flexDirection: "row", alignItems: "center" } as const satisfies ViewStyle;
export const flex1 = { flex: 1 } as const satisfies ViewStyle;
/** Fills the page, its content halfway down. */
export const middle = { flex: 1, justifyContent: "center" } as const satisfies ViewStyle;
/** Leaves the end of a scrolled page clear of the system's bar. */
export const pageEnd = {
  paddingBottom: `calc(env(safe-area-inset-bottom) + ${space.xl}px)`,
} as const satisfies ViewStyle;
export const center = {
  alignItems: "center",
  justifyContent: "center",
} as const satisfies ViewStyle;
export const screen = (): ViewStyle => ({ flex: 1, backgroundColor: color.bg() });
/** Where paper lies on paper. Between the rows of a list there is a `Separator`. */
export const divider = (): ViewStyle => ({
  borderBottomWidth: 1,
  borderBottomColor: color.border(),
});
/** A page as a card, its `CardHead` over its top. */
export const card = (): ViewStyle => ({
  backgroundColor: color.bg(),
  borderWidth: 1,
  borderColor: color.border(),
  borderRadius: CARD.edge,
  borderCurve: "continuous",
  boxShadow: shadow,
  overflow: "hidden",
});
