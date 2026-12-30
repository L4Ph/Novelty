import type { AnimatedValue, JSX } from "nsh";
import { card, CardHead, flex1, type Layout, type Look, paper, RowButton, View } from "novelty-ui";

const fill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

/** An episode: the paper that fills the screen, or a card among others, to be pressed. */
export function EpisodeCard(props: {
  title: string;
  /** It is the one the user was at. */
  marked: boolean;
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
  place: Layout;
  /** Its edge to the one before it. */
  edge: Look;
  onOpen: () => void;
  children: JSX.Element;
}) {
  return (
    <View
      testID={props.reading ? "reading" : undefined}
      // Longer by as much, so that the paper is as large as it was: its text is not set anew.
      style={[
        fill,
        props.isCard ? card() : paper(),
        { bottom: props.isCard ? -props.down : 0 },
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
          <CardHead title={props.title} marked={props.marked} />
        </View>
        <View style={fill}>
          <RowButton
            quiet
            label={props.marked ? `${props.title}、読書中` : props.title}
            onPress={() => props.onOpen()}
            style={flex1}
          />
        </View>
      </If>
    </View>
  );
}
