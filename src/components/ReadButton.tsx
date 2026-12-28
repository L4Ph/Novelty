import { Text } from "nsh";
import { Button } from "nsh/base";
import { color, focusRing, motion, space, type } from "../ui/theme";

/** The main thing to do on a work's page: the whole band reads. */
export function ReadButton(props: { label: string; episode?: string; onPress: () => void }) {
  return (
    <Button
      onPress={props.onPress}
      accessibilityLabel={[props.label, props.episode].filter(Boolean).join("、")}
      style={{
        gap: space.xs,
        padding: space.page,
        backgroundColor: color.ink(),
        transitionProperty: "opacity",
        transitionDuration: motion.instant,
      }}
      activeStyle={{ opacity: 0.8 }}
      focusVisibleStyle={focusRing()}
    >
      <>
        <Text style={{ ...type.name, color: color.onInk() }}>{props.label}</Text>
        {props.episode ? (
          <Text style={{ ...type.footnote, color: color.inkMuted(), numberOfLines: 2 }}>
            {props.episode}
          </Text>
        ) : null}
      </>
    </Button>
  );
}
