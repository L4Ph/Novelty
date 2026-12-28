import { Text, View, type ViewRef } from "nsh";
import { Switch } from "nsh/base";
import {
  color,
  divider,
  EDGE,
  finish,
  flex1,
  focusRing,
  knob,
  radius,
  row,
  space,
  touchTarget,
  type,
} from "./theme";

/** A setting switch with label and optional description. */
export function SwitchRow(props: {
  title: string;
  subtitle?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  let subtitleRef: ViewRef | null = null;
  return (
    <View
      style={{
        ...row,
        ...divider(),
        gap: space.md,
        paddingHorizontal: space.lg,
        paddingVertical: space.xs,
      }}
    >
      <View style={{ ...flex1, gap: 2, paddingVertical: space.xs }}>
        <Text style={{ ...type.body, color: color.fg() }}>{props.title}</Text>
        {props.subtitle ? (
          <View
            ref={(node) => {
              subtitleRef = node;
            }}
          >
            <Text style={{ ...type.footnote, color: color.mutedFg() }}>{props.subtitle}</Text>
          </View>
        ) : null}
      </View>
      {/* Switch exposes checked/disabled state only through classes. */}
      <Switch
        checked={props.checked}
        disabled={props.disabled === true}
        onChange={({ checked }) => props.onChange(checked)}
        accessibilityLabel={props.title}
        accessibilityDescribedBy={props.subtitle ? subtitleRef : null}
        testID={props.testID}
        hitSlop={8}
        style={{
          minHeight: touchTarget,
          minWidth: 64,
          justifyContent: "center",
          alignItems: "flex-end",
        }}
        focusVisibleStyle={focusRing()}
        trackClass="bg-off checked:bg-fill transition-colors motion-reduce:transition-none"
        trackStyle={{
          height: 28,
          width: 48,
          borderRadius: radius.full(),
          padding: 2 - EDGE,
          borderWidth: EDGE,
          borderColor: props.checked ? color.indicator() : color.off(),
          boxShadow: finish.groove().boxShadow,
        }}
        thumbClass="checked:translate-x-5 transition-transform motion-reduce:transition-none"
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
