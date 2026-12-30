//! What the screens lay their own views out with: the sizes of the components, and the looks a view
//! may have that is no component.

import { token } from "nsh";
import * as native from "novelty-ui/native";
import { look, type Layout } from "./host";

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
};
const line = () => token("border");

export const row = { flexDirection: "row", alignItems: "center" } as const satisfies Layout;
export const flex1 = { flex: 1 } as const satisfies Layout;
/** Fills the page, its content halfway down. */
export const middle = { flex: 1, justifyContent: "center" } as const satisfies Layout;
export const center = { alignItems: "center", justifyContent: "center" } as const satisfies Layout;

export const paper = () => look({ backgroundColor: color.bg() });
export const screen = () => look({ flex: 1, backgroundColor: color.bg() });
/** A screen that is all of the window: clear of what the system shows, with `top` in place of its bar. */
export const sheet = (top?: number) =>
  look({
    flex: 1,
    backgroundColor: color.bg(),
    paddingLeft: "env(safe-area-inset-left)",
    paddingRight: "env(safe-area-inset-right)",
    paddingTop: top ?? "env(safe-area-inset-top)",
    paddingBottom: "env(safe-area-inset-bottom)",
  });
/** What comes over the top of a sheet, and ends in a line: it is paper on paper. */
export const over = (top: number) =>
  look({
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingTop: top,
    paddingLeft: "env(safe-area-inset-left)",
    paddingRight: "env(safe-area-inset-right)",
    backgroundColor: color.bg(),
    borderBottomWidth: 1,
    borderBottomColor: line(),
  });
/** What the sheets lie on; `behind` when it is seen between them. */
export const stage = (behind: boolean) =>
  look({
    flex: 1,
    overflow: "hidden",
    backgroundColor: behind ? token("accent") : color.bg(),
  });
/** Where one sheet ends and the next one starts. */
export const edge = (axis: "x" | "y") =>
  look({
    position: "absolute",
    top: axis === "y" ? -1 : 0,
    left: axis === "x" ? -1 : 0,
    ...(axis === "y" ? { right: 0, height: 1 } : { bottom: 0, width: 1 }),
    backgroundColor: line(),
  });
/** A sheet as a card, its `CardHead` over its top. */
export const card = () =>
  look({
    backgroundColor: color.bg(),
    borderWidth: 1,
    borderColor: line(),
    borderRadius: CARD.edge,
    borderCurve: "continuous",
    boxShadow: shadow,
    overflow: "hidden",
  });
