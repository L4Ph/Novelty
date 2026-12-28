import { Text } from "nsh";
import { color, radius, type } from "./theme";

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger";

const TONES: Record<BadgeTone, () => { bg: string; fg: string }> = {
  neutral: () => ({ bg: color.muted(), fg: color.mutedFg() }),
  primary: () => ({ bg: color.primarySubtle(), fg: color.primary() }),
  success: () => ({ bg: color.successSubtle(), fg: color.success() }),
  warning: () => ({ bg: color.warningSubtle(), fg: color.warning() }),
  danger: () => ({ bg: color.destructiveSubtle(), fg: color.destructive() }),
};

/** Short state or classification label. */
export function Badge(props: { label: string; tone?: BadgeTone }) {
  // Called in the style: a color read here would stay as it was when the theme changes.
  const tone = () => TONES[props.tone ?? "neutral"]();
  return (
    <Text
      style={{
        ...type.caption,
        fontWeight: 600,
        borderRadius: radius.sm(),
        paddingHorizontal: 6,
        paddingVertical: 2,
        backgroundColor: tone().bg,
        color: tone().fg,
      }}
    >
      {props.label}
    </Text>
  );
}
