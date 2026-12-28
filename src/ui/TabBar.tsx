import { Text, View } from "nsh";
import { Tab, Tabs } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import {
  center,
  color,
  dividerTop,
  EDGE,
  flex1,
  focusRing,
  motion,
  radius,
  row,
  space,
  type,
} from "./theme";

/** The app's sections along the bottom of the screen. The system's bar has no color of its own to set. */
export function TabBar<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: string; icon: IconName }[];
  onChange: (value: T) => void;
  /** The safe area below the tabs. */
  bottom?: number;
}) {
  return (
    <Tabs
      orientation="horizontal"
      accessibilityLabel={props.label}
      style={{
        ...row,
        ...dividerTop(),
        backgroundColor: color.card(),
        paddingBottom: props.bottom ?? 0,
      }}
    >
      {props.options.map((option) => {
        const selected = () => props.value === option.value;
        return (
          <Tab
            selected={selected()}
            onPress={() => props.onChange(option.value)}
            accessibilityLabel={option.label}
            style={{ ...center, ...flex1, gap: space.xs, paddingVertical: space.sm }}
            hoverStyle={{ backgroundColor: color.rowHover() }}
            activeStyle={{ backgroundColor: color.rowPressed() }}
            focusVisibleStyle={focusRing()}
          >
            <>
              <View
                style={{
                  ...center,
                  width: 60,
                  height: 32,
                  borderRadius: radius.full(),
                  borderWidth: EDGE,
                  borderColor: selected() ? color.indicator() : "transparent",
                  backgroundColor: selected() ? color.accent() : "transparent",
                  transitionProperty: "colors",
                  transitionDuration: motion.instant,
                }}
              >
                <Icon name={option.icon} tone={selected() ? "on-primary" : "muted"} />
              </View>
              <Text
                // The longest label still takes one line of a 320pt screen.
                maxFontSizeMultiplier={1.3}
                style={{
                  ...type.caption,
                  fontWeight: selected() ? 600 : 400,
                  color: selected() ? color.fg() : color.mutedFg(),
                }}
              >
                {option.label}
              </Text>
            </>
          </Tab>
        );
      })}
    </Tabs>
  );
}
