import type { ViewStyle } from "nsh";
import { Tab, Tabs } from "nsh/base";
import { Icon } from "nsh-icon";
import { Txt } from "./Txt";
import { center, color, flex1, focusRing, pressed, row, iconSize, tint } from "./theme";

/** How tall the bar is, over the safe area. */
export const TAB_BAR = 64;

const styles = {
  bar: (bottom: number): ViewStyle => ({
    ...row,
    borderTopWidth: 1,
    borderTopColor: color.border(),
    backgroundColor: color.bg(),
    paddingBottom: bottom,
  }),
  tab: { ...center, ...flex1, gap: 2, minHeight: TAB_BAR } as ViewStyle,
};

/** The app's sections, the chosen one filled, along the bottom of the screen. The system's bar has no color of its own to set. */
export function TabBar<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: string; icon: string; chosen: string }[];
  onChange: (value: T) => void;
  /** The safe area below the tabs. */
  bottom: number;
}) {
  return (
    <Tabs
      orientation="horizontal"
      accessibilityLabel={props.label}
      style={styles.bar(props.bottom)}
    >
      {props.options.map((option) => {
        const selected = () => props.value === option.value;
        return (
          <Tab
            selected={selected()}
            onPress={() => props.onChange(option.value)}
            accessibilityLabel={option.label}
            style={styles.tab}
            activeStyle={pressed()}
            focusVisibleStyle={focusRing()}
          >
            <>
              <Icon
                icon={selected() ? option.chosen : option.icon}
                size={iconSize.md}
                style={tint(selected() ? "default" : "muted")}
              />
              <Txt
                kind="small"
                tone={selected() ? "default" : "muted"}
                weight={selected() ? 600 : 400}
                // The longest label still takes one line of a 320pt screen.
                maxFontSizeMultiplier={1.2}
              >
                {option.label}
              </Txt>
            </>
          </Tab>
        );
      })}
    </Tabs>
  );
}
