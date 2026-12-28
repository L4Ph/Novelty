import { reduceMotion, type ViewStyle } from "nsh";
import { Progress } from "nsh/base";
import { color, radius } from "./theme";

const line: ViewStyle = { height: 4, borderRadius: radius.full };
const styles = {
  track: (): ViewStyle => ({ ...line, backgroundColor: color.border(), overflow: "hidden" }),
  bar: (): ViewStyle => ({ ...line, backgroundColor: color.fg() }),
  pulse: (): ViewStyle => ({
    width: "33%",
    animationName: reduceMotion() ? undefined : "pulse",
    animationDuration: "1.2s",
    animationIterationCount: "infinite",
  }),
};

/** How far, 0 to 100; without a value, that something is under way. */
export function ProgressBar(props: { value?: number; label: string; width?: ViewStyle["width"] }) {
  return (
    <Progress
      value={props.value}
      indeterminate={props.value === undefined}
      accessibilityLabel={props.label}
      style={{ width: props.width ?? "100%" }}
      trackStyle={styles.track()}
      indicatorStyle={[styles.bar(), props.value === undefined ? styles.pulse() : null]}
    />
  );
}
