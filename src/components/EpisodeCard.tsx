import { View, type AnimatedValue, type JSX, type ViewStyle } from "nsh";
import { card, CardHead, color, flex1, RowButton } from "novelty-ui";

const fill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

/** An episode: the paper that fills the screen, or a card among others, to be pressed. */
export function EpisodeCard(props: {
  title: string;
  /** What is to be known of it among the others. */
  note?: string;
  /** It is the one being read. */
  reading: boolean;
  /** It is a card, or on its way there or back. */
  isCard: boolean;
  /** How much of a card it is, 0 to 1. */
  small: AnimatedValue;
  /** How far the head moves the text down. */
  down: number;
  /** How much of its width no other card lies over. */
  seen: number;
  /** Where it is, and how large. */
  place: ViewStyle;
  /** Its edge to the one before it. */
  edge: ViewStyle;
  onOpen: () => void;
  children: JSX.Element;
}) {
  return (
    <View
      testID={props.reading ? "reading" : undefined}
      // Longer by as much, so that the paper is as large as it was: its text is not set anew.
      style={[
        fill,
        { backgroundColor: color.bg() },
        props.isCard ? { ...card(), bottom: -props.down } : {},
        props.place,
      ]}
      accessibilityElementsHidden={!props.isCard && !props.reading}
      importantForAccessibility={props.isCard || props.reading ? "auto" : "no-hide-descendants"}
    >
      <View
        style={[
          fill,
          { bottom: props.isCard ? props.down : 0 },
          { translate: [0, props.small.mul(props.down)] },
        ]}
      >
        {props.children}
      </View>
      <View style={props.edge} />
      <If when={props.isCard}>
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: `${props.seen * 100}%`,
            opacity: props.small,
          }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <CardHead title={props.title} note={props.note} />
        </View>
        <View style={fill}>
          <RowButton quiet label={props.title} onPress={() => props.onOpen()} style={flex1} />
        </View>
      </If>
    </View>
  );
}
