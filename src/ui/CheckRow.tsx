import { View, type ViewStyle } from "nsh";
import { Checkbox } from "nsh/base";
import { Check } from "nsh-icon-phosphor";
import { Icon } from "nsh-icon";
import { Txt } from "./Txt";
import { center, color, focusRing, row, space, touchTarget, iconSize, tint } from "./theme";

const styles = {
  row: { ...row, gap: space.sm, minHeight: touchTarget } as ViewStyle,
  box: (on: boolean): ViewStyle => ({
    ...center,
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: on ? color.fg() : color.mutedFg(),
    backgroundColor: on ? color.fg() : "transparent",
  }),
};

export function CheckRow(props: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Checkbox
      checked={props.checked}
      onChange={({ checked }) => props.onChange(checked)}
      accessibilityLabel={props.label}
      style={styles.row}
      focusVisibleStyle={focusRing()}
      activeStyle={{ opacity: 0.6 }}
      indicatorStyle={styles.box(props.checked)}
      indicator={
        props.checked ? <Icon icon={Check} size={iconSize.sm} style={tint("inverse")} /> : <View />
      }
    >
      <Txt>{props.label}</Txt>
    </Checkbox>
  );
}
