import {
  cleanup,
  computed,
  createAnimatedValue,
  effect,
  reduceMotion,
  safeAreaInsets,
  signal,
  untracked,
  View,
  type GestureResponderEvent,
  type JSX,
  type PanEvent,
  type ViewStyle,
} from "nsh";
import { Haptics } from "nsh/mobile";
import { Txt } from "../ui/Txt";
import { color, divider, motion, popup, row, space } from "../ui/theme";

/** A finger that rests this long, in ms, makes the row small. */
const REST = 350;
/** One that slows down for this long, in ms, has the text of the episodes there asked for. */
const LOOK = 150;
/** How far a finger goes from one episode to the next while the row is small. */
const STEP = 90;
/** Faster than this, in points per second, a finger turns to the next episode from wherever it is. */
const FLICK = 300;
/** An episode is as good as in place by then, in ms: its name leaves the text. */
const LANDING = 400;
const SPRING = { stiffness: 230, damping: 29 };
/** The small row: how large an episode is, and how far the next one is, of the screen. */
const SMALL = { size: 0.7, apart: 0.75 };

/** How tall the name of an episode stands on it. */
const NAME = 64;

const fill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = {
  stage: (small: boolean): ViewStyle => ({
    flex: 1,
    overflow: "hidden",
    backgroundColor: small ? color.pressed() : color.bg(),
  }),
  sheet: (small: boolean): ViewStyle => ({
    ...fill,
    backgroundColor: color.bg(),
    ...(small ? { ...popup(), overflow: "hidden" } : {}),
  }),
  /** Where one episode's paper ends and the next one's starts. */
  edge: (axis: "x" | "y"): ViewStyle => ({
    position: "absolute",
    top: axis === "y" ? -1 : 0,
    left: axis === "x" ? -1 : 0,
    ...(axis === "y" ? { right: 0, height: 1 } : { bottom: 0, width: 1 }),
    backgroundColor: color.border(),
  }),
  /** At the edge that comes in first. */
  name: (below: boolean): ViewStyle => ({
    ...row,
    pointerEvents: "none",
    ...(below ? { borderTopWidth: 1, borderTopColor: color.border() } : divider()),
    position: "absolute",
    ...(below ? { bottom: 0 } : { top: 0, paddingTop: "env(safe-area-inset-top)" }),
    left: 0,
    right: 0,
    minHeight: NAME,
    gap: space.md,
    paddingHorizontal: space.page,
    backgroundColor: color.bg(),
  }),
};

/** What a finger leaves an episode for: the one it was flicked to, else the nearest. */
export const turnedTo = (from: number, at: number, velocity: number): number => {
  if (Math.abs(velocity) > FLICK) return from - Math.sign(velocity);
  return Math.max(from - 1, Math.min(from + 1, Math.round(at)));
};

/**
 * The episodes of a work side by side, one filling the screen. A drag moves to the next, from
 * anywhere in the text. A finger that rests on the way makes the row small, to go on through it.
 */
export function EpisodeRow(props: {
  /** The one being read. */
  episode: number;
  last: number;
  /** The way they follow each other. */
  axis: "x" | "y";
  /** Nothing moves: only the one being read is there. */
  still: boolean;
  titleOf: (episode: number) => string;
  /** A finger moved to it. */
  onTurn: (episode: number) => void;
  /** They are in view, or about to be. */
  onLook: (episodes: number[]) => void;
  children: (episode: number) => JSX.Element;
}) {
  const size = signal({ x: 0, y: 0 });
  const insets = safeAreaInsets();
  const span = () => Math.max(1, size()[props.axis]);
  const last = () => Math.max(props.last, props.episode);

  // The finger moves `moved` natively; the episode in the middle is `moved * rate + shift`.
  const moved = createAnimatedValue(0);
  const rate = createAnimatedValue(0);
  const shift = createAnimatedValue(props.episode);
  const small = createAnimatedValue(0);
  /** How much the names of the neighbors show: while anything moves. */
  const named = createAnimatedValue(0);
  let scale = { rate: 0, shift: props.episode };

  /** The row is small, or on its way back. */
  const isSmall = signal(false);
  const returning = signal(false);
  /** The episode in the middle of what is mounted. */
  const middle = signal(props.episode);
  /** Where reading was when the row became small. */
  const left = signal(props.episode);
  let target = props.episode;

  const lay = (next: { rate: number; shift: number }) => {
    scale = next;
    rate.set(next.rate);
    shift.set(next.shift);
  };
  /** One episode a screen. */
  const settle = (episode: number) => {
    moved.set(0);
    lay({ rate: -1 / span(), shift: episode });
    middle.set(episode);
  };
  effect(() => {
    span();
    untracked(() => settle(target));
  });

  const at = moved.mul(rate).add(shift);
  /** Kept to the next episode either way, or to the work; past its ends the paper gives a little. */
  const kept = computed(() => {
    const from = isSmall() ? 1 : Math.max(1, props.episode - 1);
    const to = isSmall() ? last() : Math.min(last(), props.episode + 1);
    if (from === to) return at.mul(0).add(from);
    return at.interpolate({
      inputRange: [from - 1, from, to, to + 1],
      outputRange: [from === 1 ? 0.7 : from, from, to, to === last() ? to + 0.3 : to],
    });
  });
  const apart = small.interpolate({ inputRange: [0, 1], outputRange: [1, SMALL.apart] });
  const shrunk = small.interpolate({ inputRange: [0, 1], outputRange: [1, SMALL.size] });
  const place = (episode: number): ViewStyle => {
    // A little more than the screen: the edge between two is out of sight while nothing moves.
    const along = kept()
      .mul(-1)
      .add(episode)
      .mul(span() + 2)
      .mul(apart);
    return { translate: props.axis === "x" ? [along, 0] : [0, along], scale: shrunk };
  };

  /** On its episode as far as `value` says, out over the edge for the rest: never seen through. */
  const nameStyle = (episode: number): ViewStyle => {
    const below = props.axis === "y" && !isSmall() && episode < middle();
    const value = episode === middle() ? small : named;
    const away = below ? NAME : -NAME - insets().top;
    return {
      ...styles.name(below),
      opacity: value.interpolate({ inputRange: [0, 0.01], outputRange: [0, 1] }),
      translate: [0, value.interpolate({ inputRange: [0, 1], outputRange: [away, 0] })],
    };
  };

  const shown = computed(() => {
    if (props.still) return [props.episode];
    const reach = isSmall() ? 2 : 1;
    const from = Math.max(1, middle() - reach);
    const count = Math.min(last(), middle() + reach) - from + 1;
    return Array.from({ length: Math.max(0, count) }, (_, i) => from + i);
  });

  /** Moves the row to an episode, at the speed the finger left it with. */
  const go = async (episode: number, velocity = 0) => {
    target = episode;
    if (Math.abs(episode - middle()) > 1) middle.set(episode);
    const to = (episode - scale.shift) / scale.rate;
    if (reduceMotion()) {
      moved.set(to);
      named.set(0);
    } else {
      named.set(1);
      const read = named.timing(0, { duration: motion.fast, delay: LANDING });
      if (!(await moved.spring(to, { ...SPRING, velocity })).finished) return;
      await read;
    }
    if (!drag) middle.set(target); // What comes next is made once nothing moves.
  };
  effect(() => {
    const next = props.episode;
    untracked(() => {
      if (next !== target) void go(next);
    });
  });

  /** The finger on the row, and where it last moved. */
  let drag: {
    from: number;
    start: number;
    last: number;
    rest?: ReturnType<typeof setTimeout>;
  } | null = null;
  cleanup(() => clearTimeout(drag?.rest));

  const shrink = async () => {
    const held = drag;
    if (!held || isSmall() || Math.abs(held.last - held.start) < span() / 20) return;
    const value = await moved.getValue();
    if (drag !== held) return;
    const from = props.episode;
    const here = Math.max(from - 1, Math.min(from + 1, value * scale.rate + scale.shift));
    left.set(from);
    middle.set(Math.max(1, Math.min(last(), Math.round(here))));
    isSmall.set(true);
    props.onLook(shown());
    lay({ rate: -1 / STEP, shift: here + value / STEP });
    held.start = held.last;
    held.from = here;
    Haptics.impact("light");
    if (reduceMotion()) small.set(1);
    else void small.spring(1, SPRING);
  };
  const waitForRest = () => {
    if (!drag) return;
    clearTimeout(drag.rest);
    drag.rest = setTimeout(() => void shrink(), REST);
  };
  const begin = (e: PanEvent) => {
    drag = { from: props.episode, start: e.origin[props.axis], last: e.origin[props.axis] };
    middle.set(props.episode);
    named.set(1);
    waitForRest();
  };
  const follow = (e: GestureResponderEvent) => {
    if (!drag) return;
    const now = props.axis === "x" ? e.pageX : e.pageY;
    if (Math.abs(now - drag.last) < 2) return;
    drag.last = now;
    if (!isSmall()) {
      if (now > drag.start && props.episode > 1) props.onLook([props.episode - 1]);
      waitForRest();
      return;
    }
    clearTimeout(drag.rest);
    drag.rest = setTimeout(() => props.onLook(shown()), LOOK);
    const near = Math.round(drag.from - (now - drag.start) / STEP);
    middle.set(Math.max(1, Math.min(last(), near)));
  };
  const end = async (e: PanEvent) => {
    if (!drag) return;
    clearTimeout(drag.rest);
    drag = null;
    const from = props.episode;
    const here = (e.value?.[props.axis] ?? 0) * scale.rate + scale.shift;
    const velocity = e.velocity[props.axis];
    let to = isSmall() ? Math.round(here) : turnedTo(from, here, velocity);
    if (e.cancelled) to = from;
    to = Math.max(1, Math.min(last(), to));
    target = to;
    if (to !== from) props.onTurn(to);
    if (!isSmall()) {
      void go(to, velocity);
      return;
    }
    returning.set(true);
    if (reduceMotion()) small.set(0);
    await Promise.all([go(to), reduceMotion() ? null : small.spring(0, SPRING)]);
    isSmall.set(false);
    settle(to);
    returning.set(false);
  };

  const pans = () => !props.still && !returning() && last() > 1;
  return (
    <View
      style={styles.stage(isSmall())}
      onLayout={(e) => size.set({ x: e.bounds.size.width, y: e.bounds.size.height })}
      pan={pans() ? { [props.axis]: moved } : undefined}
      onPanStart={pans() ? begin : undefined}
      onPanEnd={pans() || returning() ? (e: PanEvent) => void end(e) : undefined}
      onTouchMoveCapture={follow}
    >
      <Each of={shown()}>
        {(episode: () => number) => (
          <View
            testID={episode() === props.episode ? "reading" : undefined}
            style={[styles.sheet(isSmall()), place(episode())]}
            accessibilityElementsHidden={episode() !== props.episode}
            importantForAccessibility={episode() === props.episode ? "auto" : "no-hide-descendants"}
          >
            {props.children(episode())}
            <View style={styles.edge(props.axis)} />
            <View
              style={nameStyle(episode())}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Txt kind="title" lines={1} style={{ flex: 1 }}>
                {props.titleOf(episode())}
              </Txt>
              <If when={isSmall() && episode() === left()}>
                <Txt kind="small" tone="muted">
                  続き
                </Txt>
              </If>
            </View>
          </View>
        )}
      </Each>
    </View>
  );
}
