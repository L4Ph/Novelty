//! What of a page scrolls, and the entries of a list: one way to do each.

import {
  List,
  safeAreaInsets,
  Scroll,
  View,
  type JSX,
  type ListProps,
  type ViewStyle,
} from "nsh";
import * as native from "novelty-ui/native";
import { screen, space } from "./layout";

/** What is below it: the app's tabs, which keep clear of the system's bar, or the edge of the screen. */
type Above = "tabs" | "edge";
const useEnd = (above: () => Above) => {
  const insets = safeAreaInsets();
  return () => (above() === "edge" ? insets().bottom : 0) + space.xl;
};

/** A page that scrolls. */
export function PageScroll(props: { above: Above; children?: JSX.Element }) {
  const end = useEnd(() => props.above);
  return (
    <Scroll style={screen() as ViewStyle}>
      <View style={{ paddingBottom: end() }}>{props.children}</View>
    </Scroll>
  );
}

/** Entries, however many. */
export function Entries<T>(
  props: Pick<
    ListProps<T>,
    "footer" | "header" | "loadMoreThreshold" | "onLoadMore" | "onScroll" | "ref"
  > & {
    above: Above;
    each: readonly T[];
    keyOf: (item: T) => string;
    /** Cells are used again for another item: it is read where it is shown. */
    children: (item: () => T) => JSX.Element;
  },
) {
  const end = useEnd(() => props.above);
  return (
    <List
      each={props.each}
      keyExtractor={(item: T) => props.keyOf(item)}
      estimatedItemSize={78}
      style={{ flex: 1 }}
      contentStyle={{ paddingBottom: end() }}
      header={props.header}
      footer={props.footer}
      loadMoreThreshold={props.loadMoreThreshold}
      onLoadMore={props.onLoadMore}
      onScroll={props.onScroll}
      ref={props.ref}
    >
      {(item: () => T) => props.children(item)}
    </List>
  );
}

/** Something else to do with an entry. */
export interface EntryChoice {
  label: string;
  /** It deletes. */
  destructive?: boolean;
  onSelect: () => void;
}

/** One of the things of a list, to open: what is in it is its `EntryTitle` and what to say below. */
export function Entry(props: {
  /** What it is called. */
  title: string;
  /** What a screen reader says of all that is in it. */
  label: string;
  /** What is to be known of it at a glance. */
  note?: string;
  /** For a held finger, and for a screen reader. */
  menu?: readonly EntryChoice[];
  /** The one thing that is done often enough to be seen. */
  action?: JSX.Element;
  onPress: () => void;
  children?: JSX.Element;
}) {
  return (
    <native.Entry
      title={props.title}
      label={props.label}
      note={props.note}
      menu={(props.menu ?? []).map(({ label, destructive }) => ({
        value: label,
        label,
        destructive: destructive ?? false,
      }))}
      action={props.action}
      onPress={() => props.onPress()}
      onChoose={({ value }) => props.menu?.find(({ label }) => label === value)?.onSelect()}
    >
      {props.children}
    </native.Entry>
  );
}
