import { View, type JSX, type StyleProp, type ViewStyle } from "nsh";
import { tapped } from "./tapped";
import { focusRing, pressed } from "./theme";

/** A full-width row to press. A swipe along it is none. */
export function RowButton(props: {
  onPress: () => void;
  children?: JSX.Element;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  disabled?: boolean;
  link?: boolean;
}) {
  return (
    <View
      {...tapped(() => props.onPress())}
      disabled={props.disabled === true}
      role={props.link === true ? "link" : "button"}
      accessibilityLabel={props.accessibilityLabel}
      style={props.style}
      activeStyle={pressed()}
      focusVisibleStyle={focusRing()}
      disabledStyle={{ opacity: 0.4 }}
    >
      {props.children}
    </View>
  );
}
