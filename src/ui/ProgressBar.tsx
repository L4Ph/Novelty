import { Progress } from "nsh/base";
import { color, radius } from "./theme";

/** Determinate progress bar (value 0..100). */
export function ProgressBar(props: { value: number; label?: string }) {
  return (
    <Progress
      value={Math.max(0, Math.min(100, props.value))}
      accessibilityLabel={props.label ?? "進捗"}
      style={{ width: "100%" }}
      trackStyle={{
        height: 8,
        borderRadius: radius.full(),
        backgroundColor: color.muted(),
        overflow: "hidden",
      }}
      indicatorStyle={{
        height: 8,
        borderRadius: radius.full(),
        backgroundColor: color.indicator(),
      }}
    />
  );
}
