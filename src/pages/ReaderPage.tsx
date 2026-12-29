import {
  announce,
  computed,
  effect,
  reduceMotion,
  safeAreaInsets,
  screenReaderEnabled,
  signal,
  untracked,
  View,
  windowSize,
  type Signal,
  type ViewStyle,
} from "nsh";
import { GearSix } from "nsh-icon-phosphor";
import { Shelf } from "novelty-native";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { EpisodeRow } from "../components/EpisodeRow";
import { EpisodeSheet, settingIn, type Sheet, type SheetControl } from "../components/EpisodeSheet";
import { PageHeader } from "../components/PageHeader";
import { Button, IconButton } from "../ui/Button";
import { color, flex1, motion, row, screen, space } from "../ui/theme";
import {
  episodeKey,
  leaveAt,
  leftIn,
  nav,
  recordReading,
  settings,
  titleKey,
  type Place,
} from "../store";

const styles = {
  buttons: (): ViewStyle => ({
    ...row,
    gap: space.sm,
    padding: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border(),
  }),
  /** Over the paper, and above the screen while it is not asked for. */
  bar: (shown: boolean, top: number): ViewStyle => ({
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingTop: top,
    paddingLeft: "env(safe-area-inset-left)",
    paddingRight: "env(safe-area-inset-right)",
    backgroundColor: color.bg(),
    pointerEvents: shown ? "auto" : "none",
    translate: [0, shown ? "0%" : "-100%"],
    transitionProperty: "transform",
    transitionDuration: reduceMotion() ? 0 : motion.fast,
    transitionTimingFunction: motion.easeOut,
  }),
};

/** The room for text on the papers, as it was last: an episode is set for it before one is there. */
const room = signal({ width: 0, height: 0 });

/** So many episodes either way of one asked for are kept: fewer than Rust has the texts of. */
const KEPT = 24;

export function ReaderPage(props: {
  source: data.Source;
  workId: string;
  episode: number;
  place?: Place;
}) {
  const episode = signal(props.episode);
  const bar = signal(false);
  const leaving = signal(false);
  const sr = screenReaderEnabled;
  const insets = safeAreaInsets();
  /**
   * The status bar adds to the inset while it shows, over the paper: the paper keeps the least there
   * was at this width, so that no line moves for it, and the bar the most.
   */
  let top = { width: 0, least: 0, most: 0 };
  const tops = computed(() => {
    const { width } = windowSize();
    const inset = insets().top;
    top =
      width === top.width && !sr()
        ? { width, least: Math.min(top.least, inset), most: Math.max(top.most, inset) }
        : { width, least: inset, most: inset };
    return top;
  });

  /** What is known of the work; asked for again when an episode came with more of its contents. */
  const work = signal<data.Work | undefined>(undefined);
  const known = (index: number) => work()?.episodes.find((e) => e.index === index);
  const ask = async () => {
    work.set(await Shelf.work(props.source, props.workId));
  };
  const novel = () => work()?.novel ?? null;

  /** The episodes at hand, the neighbors ahead of the finger: one gone back to is there at once. */
  const sheets = signal<Record<number, Sheet | undefined>>({});
  const load = async (index: number) => {
    let sheet: Sheet;
    try {
      const size = room();
      const [opened] = await Promise.all([
        Shelf.open(
          props.source,
          props.workId,
          index,
          settings().isOfflineMode,
          size.width > 0 ? settingIn(size) : null,
        ),
        work() ? null : ask(),
      ]);
      if (!known(index)) await ask(); // First: what comes after this episode is asked for by it.
      sheet = opened;
    } catch (e) {
      sheet = { error: data.toAppError(e, "本文を読み込めませんでした") };
    }
    sheets.set({ ...sheets(), [index]: sheet });
  };
  const want = (...indexes: number[]) => {
    const fresh = indexes.filter((index) => sheets()[index] === undefined);
    if (fresh.length === 0) return;
    const near = Object.entries(sheets()).filter(
      ([index]) => Math.abs(Number(index) - fresh[0]) <= KEPT,
    );
    const coming = fresh.map((index) => [index, "coming"] as const);
    sheets.set(Object.fromEntries([...near, ...coming]));
    for (const index of fresh) void untracked(() => load(index));
  };
  const retry = (index: number) => {
    sheets.set({ ...sheets(), [index]: "coming" });
    void load(index);
  };
  const current = computed(() => sheets()[episode()]);
  want(props.episode);

  /** The saved table of contents may end before the work does. */
  const lastEpisode = () =>
    Math.max(novel()?.generalAllNo ?? 0, work()?.episodes.at(-1)?.index ?? 0);
  const titleOf = (index: number) => {
    const n = novel();
    if (n?.novelType === 2) return n.title ?? props.workId;
    return data.episodeTitle(index, known(index)?.subtitle);
  };
  const title = () => titleOf(episode());

  /** How much of each episode is read (0 to 1). An episode opened from its row starts over. */
  // shortcut: a share, not a character, is off by some lines when the text is set anew.
  const reads = new Map<number, Signal<number>>();
  const readOf = (index: number): Signal<number> => {
    const known = reads.get(index);
    if (known) return known;
    const read = signal(
      index === props.episode && props.place !== undefined ? leftIn(props, index) : 0,
    );
    reads.set(index, read);
    return read;
  };
  effect(() => leaveAt(props, episode(), readOf(episode())()));

  // Once it is there to be read, it is in the history, and the next one is on its way.
  effect(() => {
    const sheet = current();
    if (typeof sheet !== "object") return;
    untracked(() => {
      const index = episode();
      if (index < lastEpisode()) want(index + 1);
      if ("error" in sheet) return;
      if (sr() && !sheet.empty) announce(title());
      if (settings().isIncognito) return;
      recordReading(props, index).catch((e: unknown) => console.log("history failed", e));
    });
  });

  const turnTo = (index: number) => {
    want(index);
    if (index < episode() && index > 1) want(index - 1); // Who goes back may go on back.
    announce(titleOf(index));
    episode.set(index);
  };
  const canPrev = () => work() !== undefined && episode() > 1;
  const canNext = () => episode() < lastEpisode();
  const move = (delta: 1 | -1) => {
    if (delta > 0 ? canNext() : canPrev()) turnTo(episode() + delta);
  };

  const controls = new Map<number, SheetControl>();
  const turnPage = (delta: 1 | -1) => controls.get(episode())?.turnPage(delta);

  let touch = { x: 0, y: 0, moved: false };
  /** The middle shows the bar. The sides turn pages, and episodes where there are none. */
  const tap = (x: number, width: number) => {
    if (sr() || width <= 0 || touch.moved) return;
    const side = Math.sign(Math.trunc((x / width - 0.5) / 0.2)) as -1 | 0 | 1;
    if (side === 0) bar.set(!bar());
    else if (!settings().isVertical) move(side);
    else if (settings().isPageFlip) turnPage(side === 1 ? -1 : 1);
  };

  const ACTIONS: Record<string, () => void> = {
    previousPage: () => turnPage(-1),
    nextPage: () => turnPage(1),
    previousEpisode: () => move(-1),
    nextEpisode: () => move(1),
    toggleChrome: () => bar.set(!bar()),
  };
  const actions = [
    { name: "previousPage", label: "前のページ" },
    { name: "nextPage", label: "次のページ" },
    { name: "previousEpisode", label: "前の話" },
    { name: "nextEpisode", label: "次の話" },
    { name: "toggleChrome", label: "操作バーを表示または隠す" },
  ];

  /** The paper is what the page was opened from: the work's title, or the row of the episode. */
  const paperKey = () =>
    props.place === undefined ? episodeKey(props, episode()) : titleKey(props, props.place);

  const buttons = () => (
    <View style={styles.buttons()}>
      <Button
        label="前の話"
        variant="outline"
        disabled={!canPrev()}
        onPress={() => move(-1)}
        style={flex1}
      />
      <Button
        label="次の話"
        variant="outline"
        disabled={!canNext()}
        onPress={() => move(1)}
        style={flex1}
      />
      <Button
        label="設定"
        variant="outline"
        onPress={() => nav.push({ name: "reader-settings" })}
        style={flex1}
      />
      <Button label="閉じる" variant="outline" onPress={() => nav.pop()} style={flex1} />
    </View>
  );

  return (
    <AppPage
      title={title()}
      headerVisible={false}
      statusBarHidden={!bar() && !sr() && !leaving()}
      shared
      // The bar comes back as the page starts to leave: later, the page below would jump.
      onTransitionStart={({ closing }) => leaving.set(closing)}
      onGestureCancel={() => leaving.set(false)}
    >
      <View
        testID={paperKey()}
        sharedBounds={paperKey()}
        sharedResize="clip"
        style={screen()}
        onTouchStartCapture={(e) => {
          touch = { x: e.pageX, y: e.pageY, moved: false };
        }}
        onTouchMoveCapture={(e) => {
          if (Math.hypot(e.pageX - touch.x, e.pageY - touch.y) > 8) touch.moved = true;
        }}
      >
        <EpisodeRow
          episode={episode()}
          last={lastEpisode()}
          axis={settings().isVertical ? "y" : "x"}
          still={sr()}
          titleOf={titleOf}
          onTurn={turnTo}
          onLook={(indexes) => want(...indexes)}
          onStack={() => bar.set(false)}
        >
          {(index) => (
            <EpisodeSheet
              title={titleOf(index)}
              work={props}
              episode={index}
              sheet={sheets()[index]}
              onRetry={() => retry(index)}
              read={readOf(index)}
              top={tops().least}
              room={room}
              numbered={bar()}
              actions={actions}
              onAction={(name) => ACTIONS[name]?.()}
              onTap={tap}
              control={(control) => controls.set(index, control)}
              footer={buttons}
            />
          )}
        </EpisodeRow>
        <If when={!sr()}>
          <View
            style={styles.bar(bar(), tops().most)}
            accessibilityElementsHidden={!bar()}
            importantForAccessibility={bar() ? "auto" : "no-hide-descendants"}
          >
            <PageHeader
              title={title()}
              headerRight={
                <IconButton
                  icon={GearSix}
                  label="閲覧設定"
                  onPress={() => nav.push({ name: "reader-settings" })}
                />
              }
            />
          </View>
        </If>
      </View>
    </AppPage>
  );
}
