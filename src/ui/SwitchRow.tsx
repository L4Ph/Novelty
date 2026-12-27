import { Text, View } from "nsh";
import { Switch } from "nsh/base";
import { color, flex1, row } from "./theme";

/** A setting switch with label and optional description. */
export function SwitchRow(props: {
  title: string;
  subtitle?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ ...row, gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      <View style={{ ...flex1, gap: 2 }}>
        <Text style={{ fontSize: 16, color: color.fg() }}>{props.title}</Text>
        {props.subtitle ? (
          <Text style={{ fontSize: 12, color: color.mutedFg() }}>{props.subtitle}</Text>
        ) : null}
      </View>
      {/* Switch moves its thumb and tints its track with checked: variants only. */}
      <Switch
        checked={props.checked}
        disabled={props.disabled === true}
        onChange={({ checked }) => props.onChange(checked)}
        accessibilityLabel={props.title}
        hitSlop={8}
        style={{ minHeight: 44, justifyContent: "center" }}
        trackClass="bg-muted checked:bg-primary"
        trackStyle={{ height: 28, width: 48, borderRadius: 14, padding: 2 }}
        thumbClass="checked:translate-x-5 transition-transform"
        thumbStyle={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color.bg() }}
        disabledStyle={{ opacity: 0.4 }}
      />
    </View>
  );
}
