import { Scroll, signal, View, type ViewStyle } from "nsh";
import { Button } from "nsh/base";
import { CaretDown } from "nsh-icon-phosphor";
import { Icon } from "nsh-icon";
import { RadioRows } from "./RadioRow";
import { Sheet } from "./Sheet";
import { Txt } from "./Txt";
import { flex1, focusRing, inputShell, pressed, row, space, iconSize, tint } from "./theme";

/** Past this many, the choices rest at half the screen. */
const SHORT = 7;

const styles = {
  trigger: (): ViewStyle => ({ ...inputShell(), ...row, gap: space.sm }),
  list: { flexShrink: 1 } as ViewStyle,
  content: { paddingBottom: "calc(env(safe-area-inset-bottom) + 8px)" } as ViewStyle,
};

/** One of many. nsh/base's Select opens over the whole screen and no swipe closes it. */
export function SelectField(props: {
  label: string;
  value: string;
  items: { value: string; title: string }[];
  onChange: (value: string) => void;
}) {
  const open = signal(false);
  const current = () => props.items.find((item) => item.value === props.value)?.title ?? "";
  return (
    <View style={{ gap: space.xs }}>
      <Txt kind="small" weight={600}>
        {props.label}
      </Txt>
      <Button
        onPress={() => open.set(true)}
        expanded={open()}
        hasPopup
        accessibilityLabel={`${props.label}、${current()}`}
        style={styles.trigger()}
        activeStyle={pressed()}
        focusVisibleStyle={focusRing()}
      >
        <>
          <Txt style={flex1}>{current()}</Txt>
          <Icon icon={CaretDown} size={iconSize.sm} style={tint("muted")} />
        </>
      </Button>
      <Sheet
        title={props.label}
        open={open()}
        onClose={() => open.set(false)}
        half={props.items.length > SHORT}
      >
        <Scroll style={styles.list} contentStyle={styles.content}>
          <RadioRows
            label={props.label}
            options={props.items}
            value={props.value}
            onChange={(value) => {
              open.set(false);
              props.onChange(value);
            }}
          />
        </Scroll>
      </Sheet>
    </View>
  );
}
