import { Scroll, Text } from "nsh";
import { Tab, Tabs as BaseTabs } from "nsh/base";
import { color, divider, focusRing, row, space, touchTarget, type } from "./theme";

/** Horizontal text tabs (ranking types) that share the width; past it, they scroll. */
export function Tabs(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Scroll
      horizontal
      scrollbar={false}
      style={{ flexGrow: 0, ...divider() }}
      contentStyle={{ flexGrow: 1, paddingHorizontal: space.md }}
    >
      <BaseTabs
        orientation="horizontal"
        accessibilityLabel={props.label}
        style={{ ...row, flexGrow: 1 }}
        indicatorStyle={{ bottom: 0, height: 2, backgroundColor: color.fg() }}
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
                flexGrow: 1,
                flexShrink: 0,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: space.sm,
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
    </Scroll>
  );
}
