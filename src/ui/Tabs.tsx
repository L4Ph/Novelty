import {
  effect,
  Scroll,
  signal,
  View,
  type AnimatedValue,
  type ViewRef,
  type ViewStyle,
} from "nsh";
import { Tab, Tabs as BaseTabs } from "nsh/base";
import { Txt } from "./Txt";
import { center, color, divider, focusRing, pressed, row, space, touchTarget } from "./theme";

const styles = {
  scroll: (): ViewStyle => ({ ...divider(), flexGrow: 0 }),
  content: { flexGrow: 1, paddingHorizontal: space.md } as ViewStyle,
  row: { ...row, flexGrow: 1 } as ViewStyle,
  line: (): ViewStyle => ({ bottom: 0, height: 2, backgroundColor: color.fg() }),
  tab: {
    ...center,
    minHeight: touchTarget,
    minWidth: touchTarget,
    flexGrow: 1,
    flexShrink: 0,
    paddingHorizontal: space.sm,
  } as ViewStyle,
};

/** Text tabs that share the width; past it, they scroll. */
export function Tabs(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  /** What the tabs stand for lies side by side, each `width` wide: the line goes with its scroll. */
  pages?: { scroll: AnimatedValue; width: number };
}) {
  const frames = signal<{ x: number; width: number }[]>([]);
  const measure = (i: number, x: number, width: number) =>
    frames.update((old) => Object.assign([...old], { [i]: { x, width } }));
  const tabs: ViewRef[] = [];
  // A swipe of the pages may choose a tab that large text pushed out of sight.
  effect(() => {
    if (props.pages) tabs[props.options.findIndex((o) => o.value === props.value)]?.reveal();
  });
  /** Lies on the first tab, and moves and stretches to the others. */
  const line = (): ViewStyle => {
    const at = props.options.map((_, i) => frames()[i]);
    if (!props.pages || !at.every((frame) => frame?.width > 0)) return { opacity: 0 };
    const { scroll, width } = props.pages;
    const inputRange = at.map((_, i) => i * width);
    const follow = (outputRange: number[]) => scroll.interpolate({ inputRange, outputRange });
    return {
      ...styles.line(),
      position: "absolute",
      left: 0,
      width: at[0].width,
      transformOrigin: "left",
      translate: [follow(at.map((frame) => frame.x)), 0],
      scale: [follow(at.map((frame) => frame.width / at[0].width)), 1],
    };
  };
  return (
    <Scroll horizontal scrollbar={false} style={styles.scroll()} contentStyle={styles.content}>
      <BaseTabs
        orientation="horizontal"
        accessibilityLabel={props.label}
        style={styles.row}
        indicatorStyle={props.pages ? undefined : styles.line()}
      >
        {props.options.map((option, i) => (
          <Tab
            ref={(node: ViewRef) => {
              tabs[i] = node;
            }}
            onLayout={({ bounds }) => measure(i, bounds.origin.x, bounds.size.width)}
            selected={props.value === option.value}
            onPress={() => props.onChange(option.value)}
            accessibilityLabel={option.label}
            style={styles.tab}
            activeStyle={pressed()}
            focusVisibleStyle={focusRing()}
          >
            <Txt
              tone={props.value === option.value ? "default" : "muted"}
              weight={props.value === option.value ? 600 : 400}
            >
              {option.label}
            </Txt>
          </Tab>
        ))}
        {props.pages ? <View style={line()} /> : null}
      </BaseTabs>
    </Scroll>
  );
}
