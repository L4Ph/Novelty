import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { color, focusRing, inputBox } from "./theme";

/** Labeled text field wrapping nsh/base Input. */
export function Field(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  description?: string;
  error?: string | null;
  multiline?: boolean;
  autoFocus?: boolean;
  returnKeyType?: "search" | "done" | "go";
  onSubmit?: () => void;
}) {
  return (
    <View style={{ flexDirection: "column", gap: 4 }}>
      <Text style={{ fontSize: 14, fontWeight: 500, color: color.fg() }}>{props.label}</Text>
      <Input
        value={props.value}
        onChange={({ value }) => props.onChange(value)}
        placeholder={props.placeholder}
        multiline={props.multiline === true}
        autoFocus={props.autoFocus === true}
        returnKeyType={props.returnKeyType}
        onSubmit={() => props.onSubmit?.()}
        style={inputBox()}
        focusStyle={focusRing()}
      />
      {props.description ? (
        <Text style={{ fontSize: 12, color: color.mutedFg() }}>{props.description}</Text>
      ) : null}
      {props.error ? (
        <Text style={{ fontSize: 12, color: color.destructive() }}>{props.error}</Text>
      ) : null}
    </View>
  );
}
