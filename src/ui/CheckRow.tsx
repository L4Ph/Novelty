import { Text, View } from "nsh";
import { Checkbox } from "nsh/base";
import { Icon } from "./Icon";
import { center, color, focusRing, radius, row, space, touchTarget, type } from "./theme";

/** A labeled checkbox row. */
export function CheckRow(props: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  invalid?: boolean;
  testID?: string;
}) {
  return (
    <Checkbox
      checked={props.checked}
      disabled={props.disabled === true}
      invalid={props.invalid === true}
      onChange={({ checked }) => props.onChange(checked)}
      accessibilityLabel={props.label}
      testID={props.testID}
      hitSlop={8}
      style={{
        ...row,
        gap: space.sm,
        minHeight: touchTarget,
        paddingVertical: space.xs,
      }}
      focusVisibleStyle={focusRing()}
      activeStyle={{ opacity: 0.7 }}
      disabledStyle={{ opacity: 0.4 }}
      indicatorStyle={{
        width: 22,
        height: 22,
        borderRadius: radius.sm(),
        borderWidth: 2,
        borderColor: props.checked ? color.primary() : color.input(),
        backgroundColor: props.checked ? color.primary() : "transparent",
        ...center,
      }}
      indicator={props.checked ? <Icon name="check" size="sm" tone="on-primary" /> : <View />}
    >
      <Text style={{ ...type.body, color: color.fg() }}>{props.label}</Text>
    </Checkbox>
  );
}
