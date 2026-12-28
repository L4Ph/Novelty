import { Text } from "nsh";
import { Toggle, ToggleGroup } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import {
  color,
  EDGE,
  finish,
  focusRing,
  INSET,
  motion,
  radius,
  row,
  space,
  touchTarget,
  type,
} from "./theme";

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
        ...finish.groove(),
        gap: INSET,
        borderRadius: radius.md(),
        padding: INSET,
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
            hitSlop={INSET}
            style={{
              ...row,
              justifyContent: "center",
              flex: 1,
              minHeight: touchTarget - INSET * 2,
              gap: space.xs,
              borderRadius: radius.md() - INSET,
              paddingHorizontal: space.md,
              borderWidth: EDGE,
              ...(active
                ? finish.chosen()
                : { backgroundColor: "transparent", borderColor: "transparent" }),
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
                // Past this the longest name leaves its half on the narrowest phones.
                maxFontSizeMultiplier={1.3}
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
