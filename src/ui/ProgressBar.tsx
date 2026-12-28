import { Progress } from "nsh/base";
import { color, finish, radius } from "./theme";

/** Determinate progress bar (value 0..100). */
export function ProgressBar(props: { value: number; label?: string }) {
  return (
    <Progress
      value={Math.max(0, Math.min(100, props.value))}
      accessibilityLabel={props.label ?? "進捗"}
      style={{ width: "100%" }}
      trackStyle={{
        ...finish.groove(),
        height: 6,
        borderRadius: radius.full(),
        overflow: "hidden",
      }}
      indicatorStyle={{
        height: 6,
        borderRadius: radius.full(),
        backgroundColor: color.indicator(),
      }}
    />
  );
}
