import { Text, type StyleProp, type ViewStyle } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName, type IconTone } from "./Icon";
import {
  color,
  control,
  focusRing,
  hitSlop as smallHitSlop,
  motion,
  radius,
  row,
} from "./theme";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive";
export type ButtonSize = keyof typeof control;

interface VariantColors {
  bg: () => string;
  hover: () => string;
  active: () => string;
  border: (() => string) | null;
  fg: () => string;
  iconTone: IconTone;
}

const VARIANTS: Record<ButtonVariant, VariantColors> = {
  primary: {
    bg: color.primary,
    hover: color.primaryHover,
    active: color.primaryActive,
    border: null,
    fg: color.onPrimary,
    iconTone: "on-primary",
  },
  secondary: {
    bg: color.secondary,
    hover: color.secondaryHover,
    active: color.secondaryActive,
    border: null,
    fg: color.onSecondary,
    iconTone: "default",
  },
  outline: {
    bg: color.bg,
    hover: color.rowHover,
    active: color.rowPressed,
    border: color.input,
    fg: color.fg,
    iconTone: "default",
  },
  ghost: {
    bg: () => "transparent",
    hover: color.rowHover,
    active: color.rowPressed,
    border: null,
    fg: color.fg,
    iconTone: "default",
  },
  destructive: {
    bg: color.destructive,
    hover: color.destructiveHover,
    active: color.destructiveActive,
    border: null,
    fg: color.onDestructive,
    iconTone: "on-primary",
  },
};

function variantStyle(variant: ButtonVariant, size: ButtonSize): ViewStyle {
  const v = VARIANTS[variant];
  const c = control[size];
  return {
    ...row,
    justifyContent: "center",
    gap: c.gap,
    minHeight: c.height,
    paddingHorizontal: c.paddingX,
    borderRadius: radius.md(),
    backgroundColor: v.bg(),
    borderWidth: v.border ? 1 : 0,
    borderColor: v.border ? v.border() : "transparent",
    transitionProperty: "transform, background-color, border-color, opacity",
    transitionDuration: motion.instant,
    transitionTimingFunction: motion.easeOut,
  };
}

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  hitSlop?: number;
  expanded?: boolean | null;
  hasPopup?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** App button: semantic Button from nsh/base with the app's variants and sizes. */
export function Button(props: ButtonProps) {
  const variant = props.variant ?? "primary";
  const size = props.size ?? "md";
  const v = VARIANTS[variant];
  const c = control[size];
  return (
    <BaseButton
      onPress={props.onPress}
      disabled={props.disabled === true}
      busy={props.busy === true}
      accessibilityLabel={props.accessibilityLabel}
      accessibilityHint={props.accessibilityHint}
      testID={props.testID}
      hitSlop={props.hitSlop}
      expanded={props.expanded}
      hasPopup={props.hasPopup}
      style={[variantStyle(variant, size), props.style]}
      hoverStyle={{ backgroundColor: v.hover() }}
      activeStyle={{
        backgroundColor: v.active(),
        scale: 0.97,
      }}
      focusVisibleStyle={focusRing()}
      disabledStyle={{ opacity: 0.4 }}
    >
      <>
        {props.icon ? <Icon name={props.icon} size={size === "sm" ? "sm" : "md"} tone={v.iconTone} /> : null}
        <Text style={{ fontSize: c.fontSize, fontWeight: 600, color: v.fg() }}>{props.label}</Text>
      </>
    </BaseButton>
  );
}

export interface IconButtonProps {
  icon: IconName;
  /** Accessible name; required for icon-only buttons. */
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  selected?: boolean;
  disabled?: boolean;
  busy?: boolean;
  expanded?: boolean | null;
  hasPopup?: boolean;
  accessibilityHint?: string;
  accessibilityLabel?: string;
  testID?: string;
  hitSlop?: number;
  iconTone?: IconTone;
  style?: StyleProp<ViewStyle>;
}

/** Square icon button; `label` is its accessible name. */
export function IconButton(props: IconButtonProps) {
  const variant = props.variant ?? "ghost";
  const size = props.size ?? "md";
  const v = VARIANTS[variant];
  const c = control[size];
  const px = c.height;
  const slop = props.hitSlop ?? (size === "sm" ? smallHitSlop : undefined);
  const iconTone: IconTone =
    props.iconTone ??
    (props.selected === true && variant === "ghost" ? "primary" : v.iconTone);
  return (
    <BaseButton
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityHint={props.accessibilityHint}
      testID={props.testID}
      onPress={props.onPress ?? (() => undefined)}
      disabled={props.disabled === true}
      busy={props.busy === true}
      selected={props.selected === true}
      expanded={props.expanded}
      hasPopup={props.hasPopup}
      hitSlop={slop}
      style={[
        {
          ...row,
          justifyContent: "center",
          width: px,
          height: px,
          borderRadius: radius.md(),
          backgroundColor: props.selected === true ? color.selected() : v.bg(),
          borderWidth: v.border ? 1 : 0,
          borderColor: v.border ? v.border() : "transparent",
          transitionProperty: "transform, background-color, border-color, opacity",
          transitionDuration: motion.instant,
          transitionTimingFunction: motion.easeOut,
        },
        props.style,
      ]}
      hoverStyle={{ backgroundColor: props.selected === true ? color.selected() : v.hover() }}
      activeStyle={{ backgroundColor: v.active(), scale: 0.95 }}
      focusVisibleStyle={focusRing()}
      disabledStyle={{ opacity: 0.4 }}
    >
      <Icon
        name={props.icon}
        size={size === "sm" ? "sm" : "md"}
        tone={iconTone}
      />
    </BaseButton>
  );
}
