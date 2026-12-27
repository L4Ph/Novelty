import { Text, View } from "nsh";
import { Progress } from "nsh/base";
import { center, color, radius } from "./theme";

/** Inline loading state. */
export function Loading(props: { label?: string }) {
  return (
    <View style={{ ...center, gap: 12, paddingHorizontal: 24, paddingVertical: 32 }}>
      <Progress
        indeterminate
        accessibilityLabel={props.label ?? "読み込み中"}
        style={{ width: 160 }}
        trackStyle={{ height: 6, borderRadius: radius.sm(), backgroundColor: color.muted(), overflow: "hidden" }}
        indicatorStyle={{
          height: 6,
          width: "33%",
          borderRadius: radius.sm(),
          backgroundColor: color.primary(),
          animationName: "pulse",
          animationDuration: "1.2s",
          animationIterationCount: "infinite",
        }}
      />
      <Text style={{ fontSize: 14, color: color.mutedFg() }}>
        {props.label ?? "読み込み中…"}
      </Text>
    </View>
  );
}
