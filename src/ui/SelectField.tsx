import { Scroll, signal, Text, View } from "nsh";
import { Button, Radio, RadioGroup } from "nsh/base";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { color, flex1, focusRing, inputShell, row, space, touchTarget, type } from "./theme";

export interface SelectItemOption {
  value: string;
  title: string;
}

/** Past this many, the choices rest at half the screen. */
const SHORT = 7;

/** One of many choices. nsh/base's Select opens over the whole screen and no swipe closes it. */
export function SelectField(props: {
  label: string;
  value: string;
  items: SelectItemOption[];
  onChange: (value: string) => void;
}) {
  const open = signal(false);
  const current = () => props.items.find((item) => item.value === props.value)?.title ?? "";
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ ...type.footnote, fontWeight: 600, color: color.fg() }}>{props.label}</Text>
      <Button
        onPress={() => open.set(true)}
        expanded={open()}
        hasPopup
        accessibilityLabel={`${props.label}、${current()}`}
        style={{ ...inputShell(), ...row, gap: space.sm }}
        activeStyle={{ backgroundColor: color.rowPressed() }}
        focusVisibleStyle={focusRing()}
      >
        <>
          <Text style={{ ...type.body, ...flex1, color: color.fg() }}>{current()}</Text>
          <Icon name="chevron-down" size="sm" tone="muted" />
        </>
      </Button>
      <Sheet
        title={props.label}
        open={open()}
        onClose={() => open.set(false)}
        half={props.items.length > SHORT}
      >
        <Scroll
          style={{ flexShrink: 1 }}
          contentStyle={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 8px)" }}
        >
          <RadioGroup accessibilityLabel={props.label} axis="vertical">
            {props.items.map((item) => (
              <Radio
                checked={item.value === props.value}
                onChange={() => {
                  open.set(false);
                  props.onChange(item.value);
                }}
                accessibilityLabel={item.title}
                style={{
                  ...row,
                  gap: space.sm,
                  minHeight: touchTarget,
                  paddingHorizontal: space.page,
                }}
                hoverStyle={{ backgroundColor: color.rowHover() }}
                activeStyle={{ backgroundColor: color.rowPressed() }}
                focusVisibleStyle={focusRing()}
              >
                <>
                  <Text
                    style={{
                      ...type.body,
                      ...flex1,
                      fontWeight: item.value === props.value ? 600 : 400,
                      color: color.popoverFg(),
                    }}
                  >
                    {item.title}
                  </Text>
                  {item.value === props.value ? <Icon name="check" size="md" /> : null}
                </>
              </Radio>
            ))}
          </RadioGroup>
        </Scroll>
      </Sheet>
    </View>
  );
}
