import { Text, View } from "nsh";
import { Checkbox } from "nsh/base";
import { Icon } from "./Icon";
import { center, color, radius, row } from "./theme";

/** A labeled checkbox row. */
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
      style={{ ...row, gap: 12, minHeight: 40, paddingVertical: 6 }}
      indicatorStyle={{
        width: 20,
        height: 20,
        borderRadius: radius.sm(),
        borderWidth: 2,
        borderColor: props.checked ? color.primary() : color.border(),
        backgroundColor: props.checked ? color.primary() : "transparent",
        ...center,
      }}
      indicator={props.checked ? <Icon name="check" size="sm" color={color.onPrimary()} /> : <View />}
    >
      <Text style={{ fontSize: 16, color: color.fg() }}>{props.label}</Text>
    </Checkbox>
  );
}
