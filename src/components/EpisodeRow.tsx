import {
  batch,
  cleanup,
  computed,
  createAnimatedValue,
  effect,
  reduceMotion,
  signal,
  untracked,
  View,
  type GestureResponderEvent,
  type JSX,
  type PanEvent,
  type ViewStyle,
} from "nsh";
import { BackHandler, Haptics } from "nsh/mobile";
import {
  CARD,
  color,
  flex1,
  PRESSED,
  projected,
  restAfter,
  ROW,
  RowButton,
  space,
  THROWN,
  turnedTo,
  yielding,
} from "novelty-ui";
import { EpisodeCard } from "./EpisodeCard";

/** Where a finger slows down for this long, in ms, the text of the episodes is asked for. */
const LOOK = 150;
/** The stack, by how many episodes away one is. */
const AWAY = [-3, -2, -1, 0, 1, 2, 3];
/** From one card to the next, of the screen: what a finger has to go for each. */
const APART = { x: CARD.scale ** 3, y: CARD.scale ** 5 };
/**
 * Where the cards lie on a screen, from its top left. The next one lies over the end of this one. Those
 * before lie under its start, each a little in from the one over it: of them, the names are in sight.
 * `down` is how much longer a card is than the screen it was.
 */
export const stackOn = (
  axis: "x" | "y",
  { x: width, y: height }: { x: number; y: number },
  down: number,
) => {
  const behind = [1, 2, 3].map((n) => CARD.scale - (2 * n * space.md) / Math.max(1, width));
  const seen = axis === "y" ? behind.map((size) => size * CARD.head) : [ROW, space.lg, space.sm];
  const first = axis === "y" ? height * APART.y : width * (1 - CARD.scale);
  const apart = APART[axis] * (axis === "y" ? height : width);
  const starts = AWAY.map((away) =>
    away < 0 ? first - seen.slice(0, -away).reduce((sum, it) => sum + it) : first + away * apart,
  );
  const sizes = AWAY.map((away) => behind[-away - 1] ?? CARD.scale);
  const across = sizes.map((size) =>
    axis === "y" ? (width * (1 - size)) / 2 : (height - (height + down) * size) / 2,
  );
  return { starts, sizes, across };
};
/** No throw goes on past so many. */
const FAR = 8;

/** Where the give of an end is worked out, in episodes past it. */
const PAST = [0.1, 0.25, 0.5, 1];

const fill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = {
  stage: (small: boolean): ViewStyle => ({
    flex: 1,
    overflow: "hidden",
    backgroundColor: small ? color.pressed() : color.bg(),
  }),
  /** Where one episode's paper ends and the next one's starts. */
  edge: (axis: "x" | "y"): ViewStyle => ({
    position: "absolute",
    top: axis === "y" ? -1 : 0,
    left: axis === "x" ? -1 : 0,
    ...(axis === "y" ? { right: 0, height: 1 } : { bottom: 0, width: 1 }),
    backgroundColor: color.border(),
  }),
};

/**
 * The episodes of a work side by side, one filling the screen. A drag moves to the next, from
 * anywhere in the text. A finger that rests on the way makes a stack of them, which stays when it
 * lifts: a press opens an episode, and one beside them, or back, the one that was being read.
 */
export function EpisodeRow(props: {
  /** The one being read. */
  episode: number;
  last: number;
  /** The way they follow each other. */
  axis: "x" | "y";
  /** Nothing moves: only the one being read is there. */
  still: boolean;
  /** What the papers leave empty at their top. */
  top: number;
  titleOf: (episode: number) => string;
  /** A finger moved to it. */
  onTurn: (episode: number) => void;
  /** They are in view, or about to be. */
  onLook: (episodes: number[]) => void;
  /** They lie in a stack. */
  onStack: () => void;
  children: (episode: number) => JSX.Element;
}) {
  const size = signal({ x: 0, y: 0 });
  const span = () => Math.max(1, size()[props.axis]);
  const last = () => Math.max(props.last, props.episode);

  // The finger moves `moved` natively; the episode in the middle is `moved * rate + shift`.
  const moved = createAnimatedValue(0);
  const rate = createAnimatedValue(0);
  const shift = createAnimatedValue(props.episode);
  const small = createAnimatedValue(0);
  let scale = { rate: 0, shift: props.episode };

  /** The episodes lie in a stack, or are on their way back. */
  const stacked = signal(false);
  const returning = signal(false);
  /** The episode in the middle of what is mounted. */
  const middle = signal(props.episode);
  /** The one the row is on its way to: those beside it are there before the next finger is. */
  const ahead = signal(props.episode);
  /** The one that was being read. */
  const leftAt = signal(props.episode);
  let target = props.episode;

  const lay = (next: { rate: number; shift: number }) => {
    scale = next;
    rate.set(next.rate);
    shift.set(next.shift);
  };
  const step = () => span() * (stacked() ? APART[props.axis] : 1);
  const within = (episode: number) => Math.max(1, Math.min(last(), Math.round(episode)));
  const settle = (episode: number) => {
    moved.set(0);
    lay({ rate: -1 / step(), shift: episode });
    middle.set(episode);
  };
  effect(() => {
    span();
    untracked(() => settle(stacked() ? middle() : target));
  });

  const at = moved.mul(rate).add(shift);
  /** Kept to the next episode either way, or to the work; past its ends the paper gives a little. */
  const kept = computed(() => {
    const from = stacked() ? 1 : Math.max(1, props.episode - 1);
    const to = stacked() ? last() : Math.min(last(), props.episode + 1);
    if (from === to) return at.mul(0).add(from);
    const first = from === 1 ? 1 : 0;
    const end = to === last() ? 1 : 0;
    return at.interpolate({
      inputRange: [...PAST.map((x) => from - x).reverse(), from, to, ...PAST.map((x) => to + x)],
      outputRange: [
        ...PAST.map((x) => from - first * yielding(x)).reverse(),
        from,
        to,
        ...PAST.map((x) => to + end * yielding(x)),
      ],
    });
  });
  /** A paper leaves room at its top, which is the head's in the stack, and a margin over its text. */
  const down = () => CARD.head - space.sm - props.top;
  const laid = computed(() => stackOn(props.axis, size(), down()));
  const place = (episode: number): ViewStyle => {
    const away = kept().mul(-1).add(episode);
    const inStack = (outputRange: number[]) => away.interpolate({ inputRange: AWAY, outputRange });
    // A little more than the screen: the edge between two is out of sight while nothing moves.
    const inRow = away.mul(span() + 2);
    const along = inStack(laid().starts).sub(inRow).mul(small).add(inRow);
    const across = inStack(laid().across).mul(small);
    return {
      transformOrigin: "0 0",
      translate: props.axis === "x" ? [along, across] : [across, along],
      scale: inStack(laid().sizes).sub(1).mul(small).add(1),
    };
  };

  const shown = computed(() => {
    if (props.still) return [props.episode];
    const around = stacked() ? 3 : 1;
    const from = Math.min(middle(), ahead()) - around;
    const to = Math.max(middle(), ahead()) + around;
    const first = Math.max(1, from);
    const count = Math.max(0, Math.min(last(), to) - first + 1);
    return Array.from({ length: count }, (_, i) => first + i);
  });
  /** Those of the stack whose text can be seen. */
  const look = () => {
    const at = middle();
    props.onLook([at - 1, at, at + 1, at + 2].filter((it) => it >= 1 && it <= last()));
  };

  /** Moves the row to an episode, at the speed the finger left it with. */
  const go = async (episode: number, velocity?: number) => {
    target = episode;
    ahead.set(episode);
    if (Math.abs(episode - middle()) > 1) middle.set(episode);
    const to = (episode - scale.shift) / scale.rate;
    if (reduceMotion()) moved.set(to);
    else {
      const how = velocity === undefined ? PRESSED : { ...THROWN, velocity };
      if (!(await moved.spring(to, how)).finished) return;
    }
    if (!drag) middle.set(target);
  };
  effect(() => {
    const next = props.episode;
    untracked(() => {
      if (next !== target) void go(next);
    });
  });

  /** Moves through the stack. */
  const glide = async (episode: number, velocity: number) => {
    ahead.set(episode);
    props.onLook([episode, Math.min(last(), episode + 1)]); // On its way before the stack is.
    const to = (episode - scale.shift) / scale.rate;
    if (reduceMotion()) moved.set(to);
    else if (!(await moved.spring(to, { ...THROWN, velocity })).finished) return;
    if (drag || returning()) return;
    middle.set(episode);
    look();
  };
  /** From the stack to an episode. */
  const open = async (episode: number) => {
    if (!stacked() || returning()) return;
    returning.set(true);
    target = episode;
    ahead.set(episode);
    if (episode !== props.episode) props.onTurn(episode);
    else props.onLook([episode]); // The stack may have gone so far that it was let go.
    const to = (episode - scale.shift) / scale.rate;
    if (!reduceMotion()) {
      void moved.spring(to, PRESSED);
      await small.spring(0, PRESSED);
    }
    // At once: the episode opened must not leave the screen in between.
    batch(() => {
      small.set(0);
      middle.set(episode);
      stacked.set(false);
      settle(episode);
      returning.set(false);
    });
  };
  BackHandler.on("press", () => {
    if (!stacked()) return false;
    void open(leftAt());
    return true;
  });

  /** The finger on the row, and where it last moved. */
  let drag: {
    from: number;
    start: number;
    last: number;
    /** When it was there, and how fast it was before it slowed down. */
    time: number;
    speed: number;
    rest?: ReturnType<typeof setTimeout>;
  } | null = null;
  cleanup(() => clearTimeout(drag?.rest));

  const stack = async () => {
    const held = drag;
    if (!held || stacked() || Math.abs(held.last - held.start) < span() / 20) return;
    const value = await moved.getValue();
    if (drag !== held) return;
    const from = props.episode;
    const here = Math.max(from - 1, Math.min(from + 1, value * scale.rate + scale.shift));
    leftAt.set(from);
    middle.set(within(here));
    ahead.set(middle());
    stacked.set(true);
    lay({ rate: -1 / step(), shift: here + value / step() });
    held.start = held.last;
    held.from = here;
    look();
    props.onStack();
    Haptics.impact("light");
    if (reduceMotion()) small.set(1);
    else void small.spring(1, PRESSED);
  };
  const waitForRest = () => {
    if (!drag) return;
    clearTimeout(drag.rest);
    drag.rest = setTimeout(() => void stack(), restAfter(drag.speed));
  };
  const begin = (e: PanEvent) => {
    const start = e.origin[props.axis];
    drag = { from: props.episode, start, last: start, time: 0, speed: 0 };
    if (stacked()) {
      drag.from = (e.value?.[props.axis] ?? 0) * scale.rate + scale.shift;
      middle.set(within(drag.from));
      ahead.set(middle());
      return;
    }
    middle.set(props.episode);
    waitForRest();
  };
  const follow = (e: GestureResponderEvent) => {
    if (!drag) return;
    const now = props.axis === "x" ? e.pageX : e.pageY;
    const way = Math.abs(now - drag.last);
    if (way < 2) return;
    const speed = (way * 1000) / Math.max(1, e.timestamp - drag.time);
    // Its speed until just now: that of the last moves is that of the stop.
    drag.speed = Math.max(speed, drag.speed * 0.8);
    drag.time = e.timestamp;
    drag.last = now;
    if (!stacked()) {
      if (now > drag.start && props.episode > 1) props.onLook([props.episode - 1]);
      waitForRest();
      return;
    }
    clearTimeout(drag.rest);
    drag.rest = setTimeout(look, LOOK);
    middle.set(within(drag.from + (now - drag.start) * scale.rate));
    ahead.set(middle());
  };
  const end = (e: PanEvent) => {
    if (!drag) return;
    clearTimeout(drag.rest);
    drag = null;
    const here = (e.value?.[props.axis] ?? 0) * scale.rate + scale.shift;
    const velocity = e.velocity[props.axis];
    if (stacked()) {
      const thrown = Math.max(-FAR, Math.min(FAR, projected(velocity) * scale.rate));
      void glide(within(here + thrown), velocity);
      return;
    }
    const to = e.cancelled ? props.episode : within(turnedTo(props.episode, here, velocity));
    target = to;
    if (to !== props.episode) props.onTurn(to);
    void go(to, velocity);
  };

  const pans = () => !props.still && !returning() && last() > 1;
  return (
    <View
      style={styles.stage(stacked())}
      onLayout={(e) => size.set({ x: e.bounds.size.width, y: e.bounds.size.height })}
      pan={pans() ? { [props.axis]: moved } : undefined}
      onPanStart={pans() ? begin : undefined}
      onPanEnd={pans() ? end : undefined}
      onTouchMoveCapture={follow}
    >
      <If when={stacked()}>
        <View style={fill}>
          <RowButton
            quiet
            label="読んでいた話に戻る"
            onPress={() => void open(leftAt())}
            style={flex1}
          />
        </View>
      </If>
      <Each of={shown()}>
        {(episode: () => number) => (
          <EpisodeCard
            title={props.titleOf(episode())}
            note={episode() === leftAt() ? "読書中" : undefined}
            reading={episode() === props.episode}
            isCard={stacked()}
            small={small}
            down={down()}
            seen={props.axis === "x" && episode() < last() ? APART.x / CARD.scale : 1}
            place={place(episode())}
            edge={styles.edge(props.axis)}
            onOpen={() => void open(episode())}
          >
            {props.children(episode())}
          </EpisodeCard>
        )}
      </Each>
    </View>
  );
}
