import { View, type JSX, type ViewStyle } from "nsh";
import { Toggle, ToggleGroup } from "nsh/base";
import { Txt } from "../ui/Txt";
import { flex1, focusRing, row, space, touchTarget } from "../ui/theme";

const styles = {
  bar: { ...row, paddingLeft: space.page - space.sm, paddingRight: space.sm } as ViewStyle,
  sites: { ...row, ...flex1, alignItems: "baseline" } as ViewStyle,
  tab: {
    minHeight: touchTarget + space.sm,
    minWidth: touchTarget,
    justifyContent: "center",
    paddingHorizontal: space.sm,
  } as ViewStyle,
};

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
    <View style={styles.bar}>
      <ToggleGroup axis="horizontal" accessibilityLabel={props.label} style={styles.sites}>
        {props.options.map((option) => {
          const active = props.value === option.value;
          return (
            <Toggle
              pressed={active}
              onChange={() => props.onChange(option.value)}
              accessibilityLabel={option.label}
              style={styles.tab}
              activeStyle={{ opacity: 0.6 }}
              focusVisibleStyle={focusRing()}
            >
              <Txt
                kind={active ? "title" : "body"}
                tone={active ? "default" : "muted"}
                maxFontSizeMultiplier={1.3}
              >
                {option.label}
              </Txt>
            </Toggle>
          );
        })}
      </ToggleGroup>
      {props.children}
    </View>
  );
}
