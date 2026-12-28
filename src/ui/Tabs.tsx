import { Scroll, type ViewStyle } from "nsh";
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
}) {
  return (
    <Scroll horizontal scrollbar={false} style={styles.scroll()} contentStyle={styles.content}>
      <BaseTabs
        orientation="horizontal"
        accessibilityLabel={props.label}
        style={styles.row}
        indicatorStyle={styles.line()}
      >
        {props.options.map((option) => (
          <Tab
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
      </BaseTabs>
    </Scroll>
  );
}
