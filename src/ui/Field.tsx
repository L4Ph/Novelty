import { type InputStyle, View } from "nsh";
import { Input } from "nsh/base";
import { Txt } from "./Txt";
import { color, focusRing, inputShell, space, type } from "./theme";

const styles = {
  input: (): InputStyle => ({
    ...inputShell(),
    ...type.body,
    color: color.fg(),
    placeholderColor: color.mutedFg(),
    caretColor: color.fg(),
  }),
};

/** A named box to write in. */
export function Field(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onSubmit?: () => void;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <Txt kind="small" weight={600}>
        {props.label}
      </Txt>
      <Input
        value={props.value}
        onChange={({ value }) => props.onChange(value)}
        placeholder={props.placeholder}
        returnKeyType={props.onSubmit ? "search" : "done"}
        onSubmit={() => props.onSubmit?.()}
        accessibilityLabel={props.label}
        style={styles.input()}
        focusStyle={focusRing()}
      />
    </View>
  );
}
