import { Text, View } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { color, row, rowPress } from "./theme";

/** A single-choice row group (theme mode and similar settings). */
export function RadioRow(props: {
  label: string;
  options: { value: string; title: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <RadioGroup accessibilityLabel={props.label} axis="vertical" style={{ gap: 0 }}>
      {props.options.map((option) => (
        <Radio
          checked={props.value === option.value}
          onChange={() => props.onChange(option.value)}
          style={{ ...row, gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}
          activeStyle={rowPress()}
          hoverStyle={rowPress()}
        >
          <>
            <View
              style={{
                width: 20,
                height: 20,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 10,
                borderWidth: 2,
                borderColor: props.value === option.value ? color.primary() : color.border(),
              }}
            >
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: color.primary(),
                  opacity: props.value === option.value ? 1 : 0,
                }}
              />
            </View>
            <Text style={{ fontSize: 16, color: color.fg() }}>{option.title}</Text>
          </>
        </Radio>
      ))}
    </RadioGroup>
  );
}
