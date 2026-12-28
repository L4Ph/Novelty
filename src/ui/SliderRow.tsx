import { Text, View } from "nsh";
import { Slider } from "nsh/base";
import { color, divider, finish, knob, radius, space, type } from "./theme";

/** A labeled slider with the current value. `onChange` previews, `onChangeEnd` commits. */
export function SliderRow(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
  onChangeEnd?: (value: number) => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <View
      style={{
        ...divider(),
        gap: space.xs,
        paddingHorizontal: space.lg,
        paddingTop: space.md,
        paddingBottom: space.xs,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ ...type.body, color: color.fg() }}>{props.label}</Text>
        <Text style={{ ...type.body, fontWeight: 600, color: color.primary() }}>
          {props.format(props.value)}
        </Text>
      </View>
      <Slider
        value={props.value}
        min={props.min}
        max={props.max}
        step={props.step}
        disabled={props.disabled === true}
        testID={props.testID}
        onChange={({ value }) => props.onChange(Number(value))}
        onChangeEnd={({ value }) => (props.onChangeEnd ?? props.onChange)(Number(value))}
        accessibilityLabel={props.label}
        style={{ minHeight: 44 }}
        trackStyle={{ height: 32, justifyContent: "center" }}
        indicatorStyle={{
          ...finish.groove(),
          height: 8,
          borderRadius: radius.full(),
          borderWidth: 1,
          borderColor: color.off(),
        }}
        rangeStyle={{ borderRadius: radius.full(), backgroundColor: color.indicator() }}
        thumbClass="focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        thumbStyle={{
          width: 24,
          height: 24,
          borderRadius: radius.full(),
          ...knob,
        }}
        disabledStyle={{ opacity: 0.4 }}
      />
    </View>
  );
}
