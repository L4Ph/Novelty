import { Text, View } from "nsh";
import { Icon } from "./Icon";
import { Select } from "nsh/base";
import { color, inputShell, menuItem, popupSurface, row } from "./theme";

/** A labeled select wrapping nsh/base Select. */
export function SelectField(props: {
  label: string;
  value: string;
  items: { value: string; title: string; group?: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: "column", gap: 4 }}>
      <Text style={{ fontSize: 14, fontWeight: 500, color: color.fg() }}>{props.label}</Text>
      <Select
        items={props.items}
        value={props.value}
        onChange={({ value }) => props.onChange(value ?? "")}
        disabled={props.disabled === true}
        accessibilityLabel={props.label}
        popupStyle={popupSurface()}
        itemStyle={{ ...menuItem(), color: color.fg(), fontSize: 16 }}
        trigger={
          <View style={{ ...row, ...inputShell(), justifyContent: "space-between", gap: 8 }}>
            <Text style={{ fontSize: 16, color: color.fg() }}>
              {props.items.find((item) => item.value === props.value)?.title ?? ""}
            </Text>
            <Icon name="chevron-down" size="sm" color={color.mutedFg()} />
          </View>
        }
      />
    </View>
  );
}
