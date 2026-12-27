import { Text } from "nsh";
import { Toggle, ToggleGroup } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import { color, press, radius, row } from "./theme";

/** A single-choice segmented control wrapping ToggleGroup / Toggle. */
export function Segmented(props: {
  label: string;
  options: { value: string; label: string; icon?: IconName }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <ToggleGroup
      axis="horizontal"
      accessibilityLabel={props.label}
      style={{ ...row, gap: 4, borderRadius: radius.md(), backgroundColor: color.muted(), padding: 4 }}
    >
      {props.options.map((option) => {
        const active = props.value === option.value;
        return (
          <Toggle
            pressed={active}
            onChange={() => props.onChange(option.value)}
            accessibilityLabel={option.label}
            style={{
              ...row,
              minHeight: 36,
              gap: 6,
              borderRadius: radius.sm(),
              paddingHorizontal: 12,
              backgroundColor: active ? color.bg() : "transparent",
            }}
            activeStyle={press}
          >
            <>
              {option.icon ? (
                <Icon
                  name={option.icon}
                  size="sm"
                  color={active ? color.fg() : color.mutedFg()}
                />
              ) : null}
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: 500,
                  color: active ? color.fg() : color.mutedFg(),
                }}
              >
                {option.label}
              </Text>
            </>
          </Toggle>
        );
      })}
    </ToggleGroup>
  );
}
