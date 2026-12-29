import { View, type JSX, type StyleProp, type ViewStyle } from "nsh";
import { focusRing, pressed, touchTarget } from "./theme";

/** A full-width row to press. Android calls it a press wherever the finger leaves the row, so a swipe along it is told apart here. */
export function RowButton(props: {
  onPress: () => void;
  children?: JSX.Element;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  disabled?: boolean;
  link?: boolean;
}) {
  let from: { x: number; y: number } | null = null;
  return (
    <View
      onTouchStart={(e) => {
        from = { x: e.pageX, y: e.pageY };
      }}
      onPress={({ clickCount, pagePosition: to }) => {
        const swiped = from && Math.hypot(to.x - from.x, to.y - from.y) > touchTarget / 2;
        // A key or a screen reader presses without a finger: 0 clicks.
        if (clickCount === 0 || !swiped) props.onPress();
      }}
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
