import { Text, View } from "nsh";
import { Slider } from "nsh/base";
import { color } from "./theme";

/** A labeled slider with the current value. */
export function SliderRow(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <View style={{ gap: 4, paddingHorizontal: 16, paddingVertical: 8 }}>
      <Text style={{ fontSize: 16, color: color.fg() }}>
        {props.label}: {props.format(props.value)}
      </Text>
      <Slider
        value={props.value}
        min={props.min}
        max={props.max}
        step={props.step}
        onChange={({ value }) => props.onChange(Number(value))}
        accessibilityLabel={props.label}
        style={{ minHeight: 44 }}
        trackStyle={{ height: 24, justifyContent: "center" }}
        indicatorStyle={{ height: 6, borderRadius: 3, backgroundColor: color.muted() }}
        rangeStyle={{ borderRadius: 3, backgroundColor: color.primary() }}
        thumbStyle={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: 2,
          borderColor: color.primary(),
          backgroundColor: color.bg(),
        }}
      />
    </View>
  );
}
