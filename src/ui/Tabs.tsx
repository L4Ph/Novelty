import { Text } from "nsh";
import { Tab, Tabs as BaseTabs } from "nsh/base";
import { color, focusRing, row, space, touchTarget, type } from "./theme";

/** Horizontal text tabs (ranking types, desktop bottom navigation). */
export function Tabs(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  indicator?: boolean;
}) {
  return (
    <BaseTabs
      orientation="horizontal"
      accessibilityLabel={props.label}
      style={{ ...row, gap: space.xs, paddingHorizontal: space.lg - space.md }}
      indicatorStyle={
        props.indicator === false
          ? undefined
          : { bottom: 0, height: 2, backgroundColor: color.indicator() }
      }
    >
      {props.options.map((option) => {
        const selected = props.value === option.value;
        return (
          <Tab
            selected={selected}
            onPress={() => props.onChange(option.value)}
            accessibilityLabel={option.label}
            style={{
              minHeight: touchTarget,
              minWidth: touchTarget,
              justifyContent: "center",
              paddingHorizontal: space.md,
              backgroundColor: "transparent",
            }}
            hoverStyle={{ backgroundColor: color.rowHover() }}
            activeStyle={{ backgroundColor: color.rowPressed() }}
            focusVisibleStyle={focusRing()}
          >
            <Text
              style={{
                ...type.body,
                fontWeight: selected ? 600 : 500,
                color: selected ? color.fg() : color.mutedFg(),
              }}
            >
              {option.label}
            </Text>
          </Tab>
        );
      })}
    </BaseTabs>
  );
}
