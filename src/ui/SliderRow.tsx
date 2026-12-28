import { View, type ViewStyle } from "nsh";
import { Slider } from "nsh/base";
import { Txt } from "./Txt";
import { color, divider, flex1, radius, row, space, touchTarget } from "./theme";

const styles = {
  row: (): ViewStyle => ({ ...divider(), paddingHorizontal: space.page, paddingTop: space.md }),
  slider: { minHeight: touchTarget } as ViewStyle,
  track: { height: 32, justifyContent: "center" } as ViewStyle,
  line: (): ViewStyle => ({
    height: 4,
    borderRadius: radius.full,
    backgroundColor: color.border(),
  }),
  range: (): ViewStyle => ({ borderRadius: radius.full, backgroundColor: color.fg() }),
  thumb: (): ViewStyle => ({
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: color.fg(),
  }),
};

/** `onChange` previews, `onChangeEnd` commits. */
export function SliderRow(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
  onChangeEnd: () => void;
}) {
  return (
    <View style={styles.row()}>
      <View style={row}>
        <Txt style={flex1}>{props.label}</Txt>
        <Txt weight={600}>{props.format(props.value)}</Txt>
      </View>
      <Slider
        value={props.value}
        min={props.min}
        max={props.max}
        step={props.step}
        onChange={({ value }) => props.onChange(Number(value))}
        onChangeEnd={() => props.onChangeEnd()}
        accessibilityLabel={props.label}
        style={styles.slider}
        trackStyle={styles.track}
        indicatorStyle={styles.line()}
        rangeStyle={styles.range()}
        thumbStyle={styles.thumb()}
      />
    </View>
  );
}
