import type { ViewStyle } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon } from "nsh-icon";
import { Txt } from "./Txt";
import {
  center,
  color,
  focusRing,
  motion,
  pressed,
  radius,
  row,
  space,
  touchTarget,
  iconSize,
  tint,
} from "./theme";

/** `primary` is the one main action of a screen, `destructive` that one when it deletes, `outline` any other, `text` a quiet one. */
export type ButtonVariant = "primary" | "destructive" | "outline" | "text";

const styles = {
  button: (variant: ButtonVariant): ViewStyle => ({
    ...row,
    ...FACES[variant](),
    justifyContent: "center",
    gap: space.sm,
    minHeight: touchTarget,
    minWidth: touchTarget,
    paddingHorizontal: variant === "text" ? space.sm : space.lg,
    borderRadius: radius.control,
    transitionProperty: "colors, opacity",
    transitionDuration: motion.instant,
  }),
  icon: (on: boolean): ViewStyle => ({
    ...center,
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.control,
    backgroundColor: on ? color.fg() : "transparent",
  }),
  disabled: { opacity: 0.4 } as ViewStyle,
};

const FACES: Record<ButtonVariant, () => ViewStyle> = {
  primary: () => ({ backgroundColor: color.fg() }),
  destructive: () => ({ backgroundColor: color.destructive() }),
  outline: () => ({ borderWidth: 1.5, borderColor: color.mutedFg() }),
  text: () => ({}),
};

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: string;
  disabled?: boolean;
  /** Where it stands. */
  style?: ViewStyle;
}) {
  const variant = props.variant ?? "primary";
  const filled = variant === "primary" || variant === "destructive";
  const tone = filled ? "inverse" : "default";
  return (
    <BaseButton
      onPress={props.onPress}
      disabled={props.disabled === true}
      accessibilityLabel={props.label}
      style={[styles.button(variant), props.style]}
      activeStyle={filled ? { opacity: 0.8 } : pressed()}
      focusVisibleStyle={focusRing()}
      disabledStyle={styles.disabled}
    >
      <>
        {props.icon ? <Icon icon={props.icon} size={iconSize.md} style={tint(tone)} /> : null}
        <Txt weight={600} tone={tone}>
          {props.label}
        </Txt>
      </>
    </BaseButton>
  );
}

/** Square icon button; `label` is its accessible name. */
export function IconButton(props: {
  icon: string;
  label: string;
  onPress: () => void;
  /** What it stands for is in effect. */
  on?: boolean;
  expanded?: boolean;
  disabled?: boolean;
}) {
  return (
    <BaseButton
      onPress={props.onPress}
      disabled={props.disabled === true}
      accessibilityLabel={props.label}
      selected={props.on === true}
      expanded={props.expanded}
      style={styles.icon(props.on === true)}
      activeStyle={pressed()}
      focusVisibleStyle={focusRing()}
      disabledStyle={styles.disabled}
    >
      <Icon
        icon={props.icon}
        size={iconSize.md}
        style={tint(props.on === true ? "inverse" : "default")}
      />
    </BaseButton>
  );
}
