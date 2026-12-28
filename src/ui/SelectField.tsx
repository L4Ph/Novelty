import { Text, View } from "nsh";
import { Select } from "nsh/base";
import { Icon } from "./Icon";
import { color, focusRing, inputShell, menuItem, popupSurface, row, space, type } from "./theme";

export interface SelectItemOption {
  value: string;
  title: string;
  group?: string;
}

export interface SelectFieldProps {
  label: string;
  value: string;
  items: SelectItemOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  testID?: string;
  accessibilityLabel?: string;
}

/** A labeled select wrapping nsh/base Select with the app's trigger and popup look. */
export function SelectField(props: SelectFieldProps) {
  const current = () =>
    props.items.find((item) => item.value === props.value)?.title ?? props.placeholder ?? "";
  return (
    <View style={{ flexDirection: "column", gap: space.xs }}>
      <Text style={{ ...type.footnote, fontWeight: 600, color: color.fg() }}>{props.label}</Text>
      <Select
        items={props.items}
        value={props.value}
        onChange={({ value }) => props.onChange(value ?? "")}
        disabled={props.disabled === true}
        accessibilityLabel={props.accessibilityLabel ?? props.label}
        testID={props.testID}
        popupStyle={popupSurface()}
        backdropStyle={{ backgroundColor: color.overlay() }}
        listStyle={{ paddingVertical: space.xs }}
        itemClass="group rounded-sm focus:bg-row-hover selected:bg-muted"
        itemStyle={{ ...menuItem(), ...type.body, color: color.fg() }}
        renderItem={(entry) => (
          <View style={{ ...row, flex: 1, gap: space.sm }}>
            <Text style={{ ...type.body, flex: 1, color: color.fg() }}>{entry.title}</Text>
            <View class="opacity-0 group-selected:opacity-100">
              <Icon name="check" size="sm" tone="primary" />
            </View>
          </View>
        )}
        trigger={
          <View
            style={{
              ...row,
              ...inputShell(),
              justifyContent: "space-between",
              gap: space.sm,
              opacity: props.disabled === true ? 0.4 : 1,
            }}
            focusStyle={focusRing()}
          >
            <Text style={{ ...type.body, color: current() ? color.fg() : color.mutedFg() }}>
              {current()}
            </Text>
            <Icon name="chevron-down" size="sm" tone="muted" />
          </View>
        }
      />
    </View>
  );
}
