import { Text, View, type ViewRef } from "nsh";
import { Input } from "nsh/base";
import { color, focusRing, inputBox, space, type } from "./theme";

export interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  description?: string;
  error?: string | null;
  multiline?: boolean;
  autoFocus?: boolean;
  returnKeyType?: "search" | "done" | "go" | "next" | "send";
  onSubmit?: () => void;
  maxLength?: number;
  testID?: string;
  accessibilityLabel?: string;
}

/** Labeled text field wrapping nsh/base Input, with description/error wiring. */
export function Field(props: FieldProps) {
  let describedBy: ViewRef | null = null;
  const hasHelp = !!props.description || !!props.error;
  return (
    <View style={{ flexDirection: "column", gap: space.xs }}>
      <Text style={{ ...type.footnote, fontWeight: 600, color: color.fg() }}>{props.label}</Text>
      <Input
        value={props.value}
        onChange={({ value }) => props.onChange(value)}
        placeholder={props.placeholder}
        multiline={props.multiline === true}
        autoFocus={props.autoFocus === true}
        returnKeyType={props.returnKeyType}
        onSubmit={() => props.onSubmit?.()}
        maxLength={props.maxLength}
        testID={props.testID}
        accessibilityLabel={props.accessibilityLabel ?? props.label}
        accessibilityDescribedBy={hasHelp ? describedBy : null}
        accessibilityState={{ invalid: !!props.error }}
        style={[inputBox(), props.error ? { borderColor: color.destructive() } : null]}
        focusStyle={focusRing()}
      />
      {hasHelp ? (
        <View
          ref={(node) => {
            describedBy = node;
          }}
          style={{ gap: 2 }}
        >
          {props.description ? (
            <Text style={{ ...type.caption, color: color.mutedFg() }}>{props.description}</Text>
          ) : null}
          {props.error ? (
            <Text
              role="alert"
              accessibilityLiveRegion="assertive"
              style={{ ...type.caption, color: color.destructive() }}
            >
              {props.error}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
