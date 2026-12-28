import type { ViewStyle } from "nsh";
import { Button } from "nsh/base";
import { Txt } from "../ui/Txt";
import { color, focusRing, motion, space } from "../ui/theme";

const styles = {
  band: (): ViewStyle => ({
    padding: space.page,
    backgroundColor: color.fg(),
    transitionProperty: "opacity",
    transitionDuration: motion.instant,
  }),
};

/** The main thing to do on a work's page: the whole band reads. */
export function ReadButton(props: { label: string; episode?: string; onPress: () => void }) {
  return (
    <Button
      onPress={props.onPress}
      accessibilityLabel={[props.label, props.episode].filter(Boolean).join("、")}
      style={styles.band()}
      activeStyle={{ opacity: 0.8 }}
      focusVisibleStyle={focusRing()}
    >
      <>
        <Txt weight={600} tone="inverse">
          {props.label}
        </Txt>
        {props.episode ? (
          <Txt kind="small" tone="inverse" lines={2}>
            {props.episode}
          </Txt>
        ) : null}
      </>
    </Button>
  );
}
