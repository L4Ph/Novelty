import { reduceMotion, View, type ViewStyle } from "nsh";
import { Switch } from "nsh/base";
import { RowText } from "./Rows";
import { color, divider, focusRing, motion, radius, row, space, touchTarget } from "./theme";

const styles = {
  row: (): ViewStyle => ({
    ...row,
    ...divider(),
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.page,
    paddingVertical: space.xs,
  }),
  touch: {
    minHeight: touchTarget,
    minWidth: 64,
    justifyContent: "center",
    alignItems: "flex-end",
  } as ViewStyle,
  /** On is filled, off only drawn: off is never the stronger of the two. */
  track: (on: boolean): ViewStyle => ({
    width: 52,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: on ? color.fg() : color.mutedFg(),
    backgroundColor: on ? color.fg() : "transparent",
    justifyContent: "center",
  }),
  thumb: (on: boolean): ViewStyle => ({
    width: 20,
    height: 20,
    borderRadius: radius.full,
    backgroundColor: on ? color.bg() : color.mutedFg(),
    translate: [on ? 24 : 4, 0],
    transitionProperty: "transform, colors",
    transitionDuration: reduceMotion() ? 0 : motion.fast,
  }),
};

export function SwitchRow(props: {
  title: string;
  subtitle?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <View style={styles.row()}>
      <RowText title={props.title} subtitle={props.subtitle} />
      <Switch
        checked={props.checked}
        onChange={({ checked }) => props.onChange(checked)}
        accessibilityLabel={props.title}
        accessibilityHint={props.subtitle}
        style={styles.touch}
        focusVisibleStyle={focusRing()}
        trackStyle={styles.track(props.checked)}
        thumbStyle={styles.thumb(props.checked)}
      />
    </View>
  );
}
