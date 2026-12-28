import { Text } from "nsh";
import { Toggle, ToggleGroup } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import { color, focusRing, motion, radius, row, space, touchTarget, type } from "./theme";

/** A single-choice segmented control wrapping ToggleGroup / Toggle. */
export function Segmented(props: {
  label: string;
  options: { value: string; label: string; icon?: IconName }[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <ToggleGroup
      axis="horizontal"
      disabled={props.disabled === true}
      accessibilityLabel={props.label}
      style={{
        ...row,
        gap: space.xs,
        borderRadius: radius.md(),
        backgroundColor: color.muted(),
        padding: space.xs,
      }}
    >
      {props.options.map((option) => {
        const active = props.value === option.value;
        return (
          <Toggle
            pressed={active}
            disabled={props.disabled === true}
            onChange={() => props.onChange(option.value)}
            accessibilityLabel={option.label}
            hitSlop={space.xs}
            style={{
              ...row,
              justifyContent: "center",
              flex: 1,
              minHeight: touchTarget - space.xs * 2,
              gap: space.xs,
              borderRadius: radius.sm(),
              paddingHorizontal: space.md,
              backgroundColor: active ? color.selected() : "transparent",
              borderWidth: 1,
              borderColor: active ? color.indicator() : "transparent",
              transitionProperty: "colors, transform",
              transitionDuration: motion.instant,
            }}
            hoverStyle={{ backgroundColor: active ? color.selected() : color.rowHover() }}
            activeStyle={{ scale: 0.98 }}
            focusVisibleStyle={focusRing()}
            disabledStyle={{ opacity: 0.4 }}
          >
            <>
              {option.icon ? (
                <Icon name={option.icon} size="sm" tone={active ? "primary" : "muted"} />
              ) : null}
              <Text
                style={{
                  ...type.footnote,
                  fontWeight: active ? 600 : 500,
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
