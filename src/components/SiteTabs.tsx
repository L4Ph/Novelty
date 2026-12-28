import { Text, View, type JSX } from "nsh";
import { Toggle, ToggleGroup } from "nsh/base";
import { color, flex1, focusRing, row, space, touchTarget, type } from "../ui/theme";

/** The sites as the page's heading: the chosen one is the title, the others wait beside it. */
export function SiteTabs(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  /** The page's actions, at the right. */
  children?: JSX.Element;
}) {
  return (
    <View style={{ ...row, paddingLeft: space.page - space.sm, paddingRight: space.sm }}>
      <ToggleGroup
        axis="horizontal"
        accessibilityLabel={props.label}
        style={{ ...row, ...flex1, alignItems: "baseline" }}
      >
        {props.options.map((option) => {
          const active = props.value === option.value;
          return (
            <Toggle
              pressed={active}
              onChange={() => props.onChange(option.value)}
              accessibilityLabel={option.label}
              style={{
                minHeight: touchTarget + space.sm,
                minWidth: touchTarget,
                justifyContent: "center",
                paddingHorizontal: space.sm,
                backgroundColor: "transparent",
              }}
              activeStyle={{ opacity: 0.6 }}
              focusVisibleStyle={focusRing()}
            >
              <Text
                maxFontSizeMultiplier={1.3}
                style={{
                  ...(active ? type.title : type.body),
                  color: active ? color.fg() : color.mutedFg(),
                }}
              >
                {option.label}
              </Text>
            </Toggle>
          );
        })}
      </ToggleGroup>
      {props.children}
    </View>
  );
}
