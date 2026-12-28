import { Text } from "nsh";
import { Button } from "nsh/base";
import { center, color, focusRing, motion, radius, type } from "../ui/theme";

/** The one thing to press on an ink face. */
export function ReadButton(props: { label: string; onPress: () => void }) {
  return (
    <Button
      onPress={props.onPress}
      accessibilityLabel={props.label}
      style={{
        ...center,
        width: 60,
        height: 60,
        borderRadius: radius.full(),
        backgroundColor: color.fill(),
        transitionProperty: "transform, colors",
        transitionDuration: motion.instant,
      }}
      hoverStyle={{ backgroundColor: color.fillHover() }}
      activeStyle={{ backgroundColor: color.fillActive(), scale: motion.pressScale }}
      focusVisibleStyle={focusRing()}
    >
      <Text maxFontSizeMultiplier={1.3} style={{ ...type.bodyStrong, color: color.onFill() }}>
        読む
      </Text>
    </Button>
  );
}
