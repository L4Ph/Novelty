//! The components, typed for the screens: a screen says where one stands, never how it looks, and a
//! choice is one of those offered.

import type { ComponentHostProps, JSX, ViewStyle } from "nsh";
import * as native from "novelty-ui/native";

export type { IconName, TabFrame, ToastTone } from "novelty-ui/native";
export { confirmAction, iconNames, showAlert, showError, toast } from "novelty-ui/native";

/** Where a component stands. */
export type Place = Pick<
  ViewStyle,
  | "alignSelf"
  | "flex"
  | "flexGrow"
  | "flexShrink"
  | "margin"
  | "marginHorizontal"
  | "marginLeft"
  | "marginRight"
  | "marginTop"
  | "marginVertical"
  | "minWidth"
>;

/** What a component is known by, to a test or a screen reader. */
type Known = Pick<
  ComponentHostProps,
  | "accessibilityElementsHidden"
  | "accessibilityLevel"
  | "accessibilityLiveRegion"
  | "role"
  | "testID"
>;

/** What a component does without someone to listen: there is no button for it then. */
type Spare = "onBack" | "onMeasure" | "onRetry" | "onSubmit";
/** What someone has to answer: a button that does nothing is a mistake. */
type Answered<P> = {
  [K in keyof P as K extends Spare ? never : K extends `on${infer _}${string}` ? K : never]-?: P[K];
};
/** What is the component's own of its props. */
type Own<P> = Omit<P, keyof ComponentHostProps>;

/** A component without what would change its look. */
type Part<P> = (
  props: Own<P> & Answered<Own<P>> & Known & { style?: Place },
) => JSX.Element;
type Parts = {
  [K in keyof typeof native]: (typeof native)[K] extends (props: infer P) => JSX.Element
    ? Part<P>
    : (typeof native)[K];
};

export const {
  BarAction,
  BlockingDialog,
  Button,
  CardHead,
  CheckRow,
  DialogHost,
  Disclosure,
  EmptyState,
  Field,
  Frame,
  HoldMenu,
  Icon,
  IconButton,
  ListGroup,
  ListItem,
  Loading,
  MenuItem,
  Notice,
  Pill,
  ProgressBar,
  Questions,
  ReadButton,
  RowButton,
  SectionHeader,
  Separator,
  Sheet,
  SliderRow,
  Stat,
  SwitchRow,
  TabHeader,
  TitleBar,
  ToastViewport,
  Txt,
} = native as unknown as Parts;

/** What is the app's to move: `style` is how far along it is. */
type Moved<P> = (props: Own<P> & Known & { style: Pick<ViewStyle, "translate"> }) => JSX.Element;
export const TabEdge = native.TabEdge as unknown as Moved<native.TabEdgeProps>;
export const TabInk = native.TabInk as unknown as Moved<native.TabInkProps>;

/** `P`, where what is chosen is one of the `K` offered. */
type Chosen<P, K extends keyof P, T extends string> = Omit<
  Own<P>,
  "value" | "onChange" | K
> & {
  value: NoInfer<T>;
  onChange: (event: { value: T }) => void;
} & { [O in K]: readonly (P[O] extends (infer Option)[] ? Omit<Option, "value"> & { value: T } : never)[] };

export const Tabs = native.Tabs as unknown as <T extends string>(
  props: Chosen<native.TabsProps, "options", T>,
) => JSX.Element;
export const SiteTabs = native.SiteTabs as unknown as <T extends string>(
  props: Chosen<native.SiteTabsProps, "options", T>,
) => JSX.Element;
export const TabBar = native.TabBar as unknown as <T extends string>(
  props: Chosen<native.TabBarProps, "options", T>,
) => JSX.Element;
export const RadioRows = native.RadioRows as unknown as <T extends string>(
  props: Chosen<native.RadioRowsProps, "options", T>,
) => JSX.Element;
export const SelectField = native.SelectField as unknown as <T extends string>(
  props: Chosen<native.SelectFieldProps, "items", T>,
) => JSX.Element;
