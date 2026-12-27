import { type JSX, type StyleProp, type ViewStyle } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { color, focusRing } from "./theme";

/** A full-width tappable row built on nsh/base Button (list rows, episode rows). */
export function RowButton(props: {
  onPress: () => void;
  children?: JSX.Element;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <BaseButton
      onPress={props.onPress}
      disabled={props.disabled === true}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
      style={props.style}
      activeStyle={{ backgroundColor: color.rowPressed() }}
      hoverStyle={{ backgroundColor: color.rowHover() }}
      focusVisibleStyle={focusRing()}
      disabledStyle={{ opacity: 0.4 }}
    >
      {props.children}
    </BaseButton>
  );
}
