import { Text } from "nsh";
import { alpha, color, radius } from "./theme";

export type BadgeTone = "neutral" | "primary" | "success" | "danger";

const TONES: Record<BadgeTone, () => { bg: string; fg: string }> = {
  neutral: () => ({ bg: color.muted(), fg: color.mutedFg() }),
  primary: () => ({ bg: color.accent(), fg: color.onAccent() }),
  success: () => ({ bg: alpha(color.success(), 0.15), fg: color.success() }),
  danger: () => ({ bg: alpha(color.destructive(), 0.15), fg: color.destructive() }),
};

/** Short state or classification label. */
export function Badge(props: { label: string; tone?: BadgeTone }) {
  const tone = TONES[props.tone ?? "neutral"]();
  return (
    <Text
      style={{
        borderRadius: radius.sm(),
        paddingHorizontal: 6,
        paddingVertical: 2,
        fontSize: 12,
        fontWeight: 600,
        backgroundColor: tone.bg,
        color: tone.fg,
      }}
    >
      {props.label}
    </Text>
  );
}
