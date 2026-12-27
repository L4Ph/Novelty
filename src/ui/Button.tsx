import { Text } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import { alpha, color, focusRing, press, radius, row } from "./theme";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md";

const VARIANTS: Record<
  ButtonVariant,
  { bg: (() => string) | null; border: (() => string) | null; fg: () => string }
> = {
  primary: { bg: () => color.primary(), border: null, fg: () => color.onPrimary() },
  secondary: { bg: () => color.secondary(), border: null, fg: () => color.onSecondary() },
  outline: { bg: () => color.bg(), border: () => color.border(), fg: () => color.fg() },
  ghost: { bg: null, border: null, fg: () => color.fg() },
  destructive: { bg: () => color.destructive(), border: null, fg: () => color.onDestructive() },
};

const HEIGHTS: Record<ButtonSize, number> = { sm: 36, md: 44 };
const FONT_SIZES: Record<ButtonSize, number> = { sm: 14, md: 16 };

function variantStyle(variant: ButtonVariant, size: ButtonSize) {
  const v = VARIANTS[variant];
  return {
    ...row,
    justifyContent: "center" as const,
    gap: 8,
    minHeight: HEIGHTS[size],
    paddingHorizontal: size === "sm" ? 12 : 16,
    borderRadius: radius.md(),
    backgroundColor: v.bg ? v.bg() : "transparent",
    borderWidth: v.border ? 1 : 0,
    borderColor: v.border ? v.border() : "transparent",
  };
}

/** App button: semantic Button from nsh/base with the app's variants and sizes. */
export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
}) {
  const variant = props.variant ?? "secondary";
  const size = props.size ?? "md";
  const fg = VARIANTS[variant].fg;
  return (
    <BaseButton
      onPress={props.onPress}
      disabled={props.disabled === true}
      busy={props.busy === true}
      style={variantStyle(variant, size)}
      activeStyle={press}
      hoverStyle={variant === "ghost" ? { backgroundColor: color.muted() } : undefined}
      focusVisibleStyle={focusRing()}
      disabledStyle={{ opacity: 0.4 }}
    >
      <>
        {props.icon ? <Icon name={props.icon} size="sm" color={fg()} /> : null}
        <Text style={{ fontSize: FONT_SIZES[size], fontWeight: 600, color: fg() }}>
          {props.label}
        </Text>
      </>
    </BaseButton>
  );
}

/** Square icon button; `label` is its accessible name. */
export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
}) {
  const variant = props.variant ?? "ghost";
  const v = VARIANTS[variant];
  const px = props.size === "sm" ? 36 : 44;
  return (
    <BaseButton
      accessibilityLabel={props.label}
      onPress={props.onPress ?? (() => undefined)}
      disabled={props.disabled === true}
      style={{
        ...row,
        justifyContent: "center",
        width: px,
        height: px,
        borderRadius: radius.md(),
        backgroundColor: v.bg ? v.bg() : "transparent",
        borderWidth: v.border ? 1 : 0,
        borderColor: v.border ? v.border() : "transparent",
      }}
      activeStyle={press}
      hoverStyle={variant === "ghost" ? { backgroundColor: alpha(color.muted(), 1) } : undefined}
      focusVisibleStyle={focusRing()}
      disabledStyle={{ opacity: 0.4 }}
    >
      <Icon name={props.icon} color={v.fg()} />
    </BaseButton>
  );
}
