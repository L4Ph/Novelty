import type { GestureResponderEvent, PressEvent } from "nsh";
import { touchTarget } from "./theme";

/**
 * A press, and not a swipe that starts on the view: Android calls it a press wherever the finger
 * leaves the view. Spread on what is dragged along or around.
 */
export function tapped(onPress: () => void) {
  let from: { x: number; y: number } | null = null;
  return {
    onTouchStart: (e: GestureResponderEvent) => {
      from = { x: e.pageX, y: e.pageY };
    },
    onPress: ({ clickCount, pagePosition: to }: PressEvent) => {
      const swiped = from && Math.hypot(to.x - from.x, to.y - from.y) > touchTarget / 2;
      // A key or a screen reader presses without a finger: 0 clicks.
      if (clickCount === 0 || !swiped) onPress();
    },
  };
}
