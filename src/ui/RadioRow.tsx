import { Text, View } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { color, divider, focusRing, radius, row, space, touchTarget, type } from "./theme";

/** A single-choice row group (theme mode and similar settings). */
export function RadioRow(props: {
  label: string;
  options: { value: string; title: string; description?: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <RadioGroup accessibilityLabel={props.label} axis="vertical" style={{ gap: 0 }}>
      {props.options.map((option) => {
        const checked = props.value === option.value;
        return (
          <Radio
            checked={checked}
            onChange={() => props.onChange(option.value)}
            style={{
              ...row,
              ...divider(),
              gap: space.md,
              minHeight: touchTarget,
              paddingHorizontal: space.lg,
              paddingVertical: space.sm,
            }}
            activeStyle={{ backgroundColor: color.rowPressed() }}
            hoverStyle={{ backgroundColor: color.rowHover() }}
            focusVisibleStyle={focusRing()}
          >
            <>
              <View
                style={{
                  width: 22,
                  height: 22,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radius.full(),
                  borderWidth: 2,
                  borderColor: checked ? color.indicator() : color.off(),
                }}
              >
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: radius.full(),
                    backgroundColor: color.indicator(),
                    opacity: checked ? 1 : 0,
                  }}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ ...type.body, color: color.fg() }}>{option.title}</Text>
                {option.description ? (
                  <Text style={{ ...type.footnote, color: color.mutedFg() }}>
                    {option.description}
                  </Text>
                ) : null}
              </View>
            </>
          </Radio>
        );
      })}
    </RadioGroup>
  );
}
