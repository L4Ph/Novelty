import { reduceMotion, Text, View } from "nsh";
import { Progress } from "nsh/base";
import { center, color, radius, space, type } from "./theme";

/** Inline loading state. Wrap in a flex-centered view for full-screen loading. */
export function Loading(props: { label?: string; compact?: boolean }) {
  const label = props.label ?? "読み込み中";
  return (
    <View
      style={{
        ...center,
        gap: props.compact === true ? space.sm : space.md,
        paddingHorizontal: space.xl,
        paddingVertical: props.compact === true ? space.sm : space.xxl,
      }}
    >
      <Progress
        indeterminate
        accessibilityLabel={label}
        style={{ width: 160 }}
        trackStyle={{
          height: 6,
          borderRadius: radius.full(),
          backgroundColor: color.muted(),
          overflow: "hidden",
        }}
        indicatorStyle={{
          height: 6,
          width: "33%",
          borderRadius: radius.full(),
          backgroundColor: color.indicator(),
          animationName: reduceMotion() ? undefined : "pulse",
          animationDuration: reduceMotion() ? undefined : "1.2s",
          animationIterationCount: reduceMotion() ? undefined : "infinite",
        }}
      />
      <Text
        role="status"
        accessibilityLiveRegion="polite"
        style={{ ...type.footnote, color: color.mutedFg() }}
      >
        {props.label ?? "読み込み中…"}
      </Text>
    </View>
  );
}
