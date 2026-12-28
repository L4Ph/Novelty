import { type JSX, type StyleProp, type ViewStyle } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { focusRing, pressed } from "./theme";

/** A full-width row to press. */
export function RowButton(props: {
  onPress: () => void;
  children?: JSX.Element;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  disabled?: boolean;
  link?: boolean;
}) {
  return (
    <BaseButton
      onPress={props.onPress}
      disabled={props.disabled === true}
      role={props.link === true ? "link" : undefined}
      accessibilityLabel={props.accessibilityLabel}
      style={props.style}
      activeStyle={pressed()}
      focusVisibleStyle={focusRing()}
      disabledStyle={{ opacity: 0.4 }}
    >
      {props.children}
    </BaseButton>
  );
}
