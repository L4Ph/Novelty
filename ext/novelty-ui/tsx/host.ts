//! NSH's own views as the screens may use them: they place what they hold and move it, and have no
//! look. A ground, a line, a corner, a margin and the room at an edge are for the components and for
//! the looks of `./layout` to give, so that one thing cannot be drawn in two ways.

import * as nsh from "nsh";
import type { JSX, ScrollProps, ViewProps, ViewStyle } from "nsh";

/**
 * Of a style, `K` alone. The rest is forbidden by name: TypeScript lets a style that is kept in a
 * variable have more than is asked for.
 */
export type Only<K extends keyof ViewStyle> = Pick<ViewStyle, K> & {
  readonly [Other in Exclude<keyof ViewStyle, K>]?: never;
};

/** Where things stand, how they move, and whether they are seen. */
export type Layout = Only<
  | "alignItems"
  | "alignSelf"
  | "bottom"
  | "columnGap"
  | "flex"
  | "flexDirection"
  | "flexGrow"
  | "flexShrink"
  | "flexWrap"
  | "gap"
  | "height"
  | "justifyContent"
  | "left"
  | "minHeight"
  | "minWidth"
  | "opacity"
  | "overflow"
  | "pointerEvents"
  | "position"
  | "right"
  | "rowGap"
  | "scale"
  | "top"
  | "transformOrigin"
  | "transitionDuration"
  | "transitionProperty"
  | "transitionTimingFunction"
  | "translate"
  | "width"
>;

declare const made: unique symbol;
/** A look the design system made. A screen puts it on a view, and cannot make or change one. */
export type Look = { readonly [made]: true } & { readonly [K in keyof ViewStyle]?: never };
export const look = (style: ViewStyle) => style as unknown as Look;

export type Placed = Layout | Look | readonly Placed[] | undefined;
type Bare<P> = Omit<
  P,
  "activeStyle" | "class" | "classList" | "contentClass" | "contentStyle" | "style"
> & { style?: Placed };

export const View = nsh.View as (props: Bare<ViewProps>) => JSX.Element;
export const Scroll = nsh.Scroll as (props: Bare<ScrollProps>) => JSX.Element;
