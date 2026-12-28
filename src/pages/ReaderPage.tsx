import {
  announce,
  Canvas,
  computed,
  createMotion,
  effect,
  safeAreaInsets,
  Scroll,
  screenReaderEnabled,
  signal,
  Text,
  token,
  untracked,
  View,
  windowSize,
  type CanvasRenderingContext2D,
} from "nsh";
import { Typesetter } from "novelty-native";
import GenEiKoburi from "../../assets/fonts/GenEiKoburiMin6-R.ttf";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { color, divider, flex1, motion, radius, row, space, type } from "../ui/theme";
import {
  episodeKey,
  invalidateDownloads,
  nav,
  recordReadingHistory,
  settings,
  titleKey,
  type Place,
} from "../store";

interface TextOp {
  t: string;
  text: string;
  x: number;
  y: number;
  size: number;
  rotate?: boolean;
  scale?: number;
  boxWidth?: number;
}

interface LayoutResult {
  width: number;
  height: number;
  contentWidth: number;
  contentHeight: number;
  pages: TextOp[][];
}

/** Where each work was left, for reading on while the app is open. */
const left: Record<string, { episode: number; read: number } | undefined> = {};

export function ReaderPage(props: {
  source: data.Source;
  workId: string;
  episode: number;
  place?: Place;
}) {
  const episode = signal(props.episode);
  const episodeDirection = signal(0);
  const episodeMotion = createMotion();
  const appbar = signal(false);
  const leaving = signal(false);
  const widthSig = signal(0);
  const heightSig = signal(0);
  const touch = { startX: 0, startY: 0, moved: false };

  const vertical = () => settings().isVertical;
  const pageFlip = () => settings().isVertical && settings().isPageFlip;
  const sr = screenReaderEnabled;
  const insets = safeAreaInsets();
  /**
   * The top of the paper. The status bar adds to the inset while it shows, over the paper: it keeps
   * the least there was at this width, so that no line moves for it.
   */
  let top = { width: 0, inset: 0 };
  const paperTop = computed(() => {
    const { width } = windowSize();
    const inset = insets().top;
    top = { width, inset: width === top.width && !sr() ? Math.min(top.inset, inset) : inset };
    return top.inset;
  });

  const loaded = computed(async () => {
    const src = props.source;
    const wid = props.workId;
    const ep = episode();
    const st = untracked(() => settings());
    let d = await data.novelDetail(src, wid);
    if (!st.isOfflineMode && d.novel && !d.episodes.some((e) => e.index === ep)) {
      try {
        await data.saveToc(
          src,
          wid,
          await data.fetchTocPage(src, wid, data.tocPageOf(ep), d.novel),
        );
        d = await data.novelDetail(src, wid);
        invalidateDownloads();
      } catch (e) {
        console.log("toc failed", e); // The number alone still finds most bodies.
      }
    }
    const meta = d.episodes.find((e) => e.index === ep) ?? { index: ep };
    let hybrid = "";
    let error: data.AppError | null = null;
    let fallback: string | null = null;
    try {
      const res = await data.loadEpisodeContent(src, wid, meta, d.novel, st);
      hybrid = res.hybrid;
      fallback = res.fallback ?? null;
      if (!st.isIncognito) {
        try {
          await recordReadingHistory(src, wid, ep);
        } catch (e) {
          console.log("history failed", e);
        }
      }
    } catch (e) {
      error = data.toAppError(e, "本文を読み込めませんでした");
    }
    return {
      episode: ep,
      novel: d.novel,
      episodes: d.episodes,
      content: hybrid,
      error,
      fallback,
    };
  });

  /** The episode turned to, once it is there: until then `loaded` holds the one before. */
  const current = () => (loaded()?.episode === episode() ? loaded() : undefined);
  const content = () => current()?.content ?? "";
  const error = () => current()?.error ?? null;
  const novel = () => loaded()?.novel ?? null;
  const fallback = () => current()?.fallback ?? null;

  /** How much of the episode is read (0 to 1). An episode opened from its row starts over. */
  // shortcut: a share, not a character, is off by some lines when the text is set anew.
  const work = `${props.source}:${props.workId}`;
  const last = props.place === undefined ? undefined : left[work];
  const read = signal(last?.episode === props.episode ? last.read : 0);
  effect(() => {
    left[work] = { episode: episode(), read: read() };
  });

  const layout = computed(() => {
    const st = settings();
    const c = content();
    const w = widthSig();
    const h = heightSig();
    if (!c || w <= 0 || (st.isVertical && h <= 0)) {
      return { width: w, height: h, contentWidth: w, contentHeight: h, pages: [] } as LayoutResult;
    }
    const availW = Math.max(1, w - 32);
    const availH = st.isVertical ? Math.max(1, h - 32) : 0;
    return JSON.parse(
      Typesetter.layout(
        c,
        st.fontSize,
        st.lineHeight,
        availW,
        availH,
        st.isVertical,
        st.isRubyEnabled,
        st.isVertical && st.isPageFlip,
      ),
    ) as LayoutResult;
  });

  const totalPages = computed(() => Math.max(1, layout().pages.length));
  const safePage = computed(() => Math.round(read() * (totalPages() - 1)));

  const titleOf = (index: number) => {
    const n = novel();
    if (n?.novelType === 2) return n.title ?? props.workId;
    return data.episodeTitle(index, loaded()?.episodes.find((e) => e.index === index)?.subtitle);
  };
  const title = () => titleOf(episode());

  /** The saved table of contents may end before the work does. */
  const lastEpisode = () =>
    Math.max(novel()?.generalAllNo ?? 0, loaded()?.episodes.at(-1)?.index ?? 0);
  const canPrevEpisode = () => loaded() !== undefined && episode() > 1;
  const canNextEpisode = () => episode() < lastEpisode();

  const moveEpisode = (delta: 1 | -1) => {
    if (!(delta > 0 ? canNextEpisode() : canPrevEpisode())) return;
    const next = episode() + delta;
    announce(titleOf(next));
    episodeDirection.set(delta);
    episode.set(next);
    read.set(0);
  };

  const turnPage = (delta: number) => {
    const next = safePage() + delta;
    if (next < 0 || next >= totalPages()) return;
    read.set(next / (totalPages() - 1));
    announce(`ページ ${next + 1} / ${totalPages()}`);
  };

  const handleTap = (x: number, width: number) => {
    if (sr() || width <= 0 || touch.moved) return;
    let zone: "start" | "center" | "end" = "center";
    if (x < width * 0.3) zone = "start";
    else if (x > width * 0.7) zone = "end";
    if (zone === "center") {
      appbar.set(!appbar());
      return;
    }
    if (vertical() && !pageFlip()) return;
    if (vertical() && pageFlip()) {
      turnPage(zone === "start" ? 1 : -1);
      return;
    }
    moveEpisode(zone === "end" ? 1 : -1);
  };

  const handleTouchStart = (e: { locationX: number; locationY: number }) => {
    touch.startX = e.locationX;
    touch.startY = e.locationY;
    touch.moved = false;
  };

  const handleTouchEnd = (e: { locationX: number; locationY: number }) => {
    const dx = e.locationX - touch.startX;
    const dy = e.locationY - touch.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (absX >= 8 || absY >= 8) touch.moved = true;
    if (absX < 12 && absY < 12) return;
    if (vertical() && pageFlip()) {
      if (absX > 40 && absX > absY) {
        turnPage(dx > 0 ? 1 : -1);
      } else if (absY > 60) {
        moveEpisode(dy < 0 ? 1 : -1);
      }
      return;
    }
    if (vertical() && !pageFlip()) {
      if (absY > 60 && absY > absX) moveEpisode(dy < 0 ? 1 : -1);
      return;
    }
    if (absX > 60 && absX > absY) {
      moveEpisode(dx < 0 ? 1 : -1);
    }
  };

  const handleAccessibilityAction = (actionName: string) => {
    switch (actionName) {
      case "nextPage":
        turnPage(1);
        break;
      case "previousPage":
        turnPage(-1);
        break;
      case "nextEpisode":
        moveEpisode(1);
        break;
      case "previousEpisode":
        moveEpisode(-1);
        break;
      case "toggleChrome":
        appbar.set(!appbar());
        break;
      default:
        break;
    }
  };

  effect(() => {
    const isSr = sr();
    const t = title();
    const c = content();
    if (isSr && c) announce(t);
  });

  let lastAnimatedEpisode = -1;
  effect(() => {
    const loadedValue = loaded();
    const ep = episode();
    if (!loadedValue || loadedValue.episode !== ep || !loadedValue.content || loadedValue.error) {
      return;
    }
    if (lastAnimatedEpisode === ep) return;
    lastAnimatedEpisode = ep;
    const direction = episodeDirection();
    const offset = direction === 0 ? 0 : (vertical() ? -direction : direction) * 24;
    void episodeMotion.play({
      duration: motion.base,
      keyframes: [
        { opacity: 0, translateX: offset },
        { opacity: 1, translateX: 0 },
      ],
    });
  });

  const drawOps = (cx: CanvasRenderingContext2D, ops: TextOp[], ox: number, oy: number) => {
    cx.fillStyle = token("reader-foreground");
    cx.textAlign = "left";
    cx.textBaseline = "top";
    for (const op of ops) {
      cx.font = `${op.size}px ${GenEiKoburi}`;
      if (op.rotate) {
        const scale = op.scale ?? 1;
        const box = op.boxWidth ?? op.size * scale;
        cx.save();
        cx.translate(ox + op.x + box, oy + op.y);
        cx.rotate(Math.PI / 2);
        cx.scale(scale, scale);
        cx.fillText(op.text, 0, 0);
        cx.restore();
      } else {
        cx.fillText(op.text, ox + op.x, oy + op.y);
      }
    }
  };

  const headerRight = () => (
    <IconButton
      icon="settings"
      size="sm"
      label="閲覧設定"
      onPress={() => nav.push({ name: "reader-settings" })}
    />
  );

  const canvasLabel = () => {
    const base = title();
    if (pageFlip()) return `${base}。ページ ${safePage() + 1} / ${totalPages()}`;
    return `${base}。本文`;
  };

  const canvasActions = [
    { name: "previousPage", label: "前のページ" },
    { name: "nextPage", label: "次のページ" },
    { name: "previousEpisode", label: "前の話" },
    { name: "nextEpisode", label: "次の話" },
    { name: "toggleChrome", label: "操作バーを表示または隠す" },
  ];

  /** Text that scrolls: columns to the left, rows down. */
  const screen = () => (vertical() ? widthSig() : heightSig());
  const textLength = () =>
    Math.max(screen(), (vertical() ? layout().contentWidth : layout().contentHeight) + 32);
  const scrollRoom = () => textLength() - screen();
  const scrolledTo = (offset: number) => {
    const passed = vertical() ? scrollRoom() - offset : offset;
    read.set(Math.max(0, Math.min(1, passed / Math.max(1, scrollRoom()))));
  };
  /** Where the canvas starts: it has the screen before and two after, as a whole episode is too much to draw. */
  const canvasStart = computed(
    () => Math.max(0, Math.floor((read() * scrollRoom()) / Math.max(1, screen())) - 1) * screen(),
  );
  const scrolledText = () => (
    <View
      style={{
        width: vertical() ? textLength() : "100%",
        height: vertical() ? "100%" : textLength(),
        overflow: "hidden",
      }}
    >
      <Canvas
        style={{
          position: "absolute",
          top: vertical() ? 0 : canvasStart(),
          right: vertical() ? canvasStart() : 0,
          width: vertical() ? screen() * 4 : "100%",
          height: vertical() ? "100%" : screen() * 4,
        }}
        accessible
        accessibilityLabel={canvasLabel()}
        accessibilityActions={canvasActions}
        onAccessibilityAction={(e) => handleAccessibilityAction(e.actionName)}
        onPress={(e) => handleTap(e.pagePosition.x - insets().left, widthSig())}
        draw={(cx, { width, height }) => {
          const x = vertical() ? canvasStart() + width - layout().contentWidth - 16 : 16;
          const y = vertical() ? 16 : 16 - canvasStart();
          const ops = (layout().pages[0] ?? []).filter((op) =>
            vertical()
              ? op.x + x > -100 && op.x + x < width + 100
              : op.y + y > -100 && op.y + y < height + 100,
          );
          drawOps(cx, ops, x, y);
        }}
      />
    </View>
  );

  /** The paper is what the page was opened from: the work's title, or the row of the episode. */
  const paperKey = () =>
    props.place === undefined ? episodeKey(props, episode()) : titleKey(props, props.place);

  return (
    <AppPage
      title={title()}
      headerVisible={sr() ? false : appbar()}
      headerOver
      headerRight={sr() ? undefined : headerRight()}
      statusBarHidden={!appbar() && !sr() && !leaving()}
      shared
      // The bar comes back as the page starts to leave: later, the page below would jump.
      onTransitionStart={({ closing }) => leaving.set(closing)}
      onGestureCancel={() => leaving.set(false)}
    >
      <View
        testID={paperKey()}
        sharedBounds={paperKey()}
        sharedResize="clip"
        style={{ ...flex1, backgroundColor: color.readerBg() }}
      >
        <View style={[flex1, episodeMotion.style]}>
          <If when={current() === undefined && loaded.loading()}>
            <View style={{ ...flex1, justifyContent: "center" }}>
              <Loading label="本文を読み込み中…" />
            </View>
          </If>
          <If when={error() !== null}>
            <EmptyState
              icon="circle-alert"
              title={error()?.title ?? "本文を読み込めませんでした"}
              description={error()?.message}
              action={
                <View style={{ ...row, gap: space.sm }}>
                  <Button label="再試行" variant="outline" onPress={() => loaded.refetch()} />
                  <Button label="戻る" variant="outline" onPress={() => nav.pop()} />
                </View>
              }
            />
          </If>
          <If
            when={
              current() !== undefined && error() === null && content() === "" && !loaded.loading()
            }
          >
            <EmptyState
              icon="book-open"
              title="本文がありません"
              description="この話には本文がありません。"
              action={<Button label="戻る" variant="outline" onPress={() => nav.pop()} />}
            />
          </If>
          <If when={error() === null && content() !== ""}>
            <View
              style={{
                ...flex1,
                backgroundColor: color.readerBg(),
                paddingLeft: "env(safe-area-inset-left)",
                paddingRight: "env(safe-area-inset-right)",
                paddingTop: paperTop(),
                paddingBottom: "env(safe-area-inset-bottom)",
              }}
            >
              <If when={sr()}>
                <View
                  style={[{ ...flex1, backgroundColor: color.readerBg() }, episodeMotion.style]}
                >
                  <Scroll style={flex1}>
                    <View style={{ padding: space.lg, gap: space.lg }}>
                      <Text
                        role="header"
                        accessibilityLevel={1}
                        style={{ ...type.title, color: color.readerFg() }}
                      >
                        {title()}
                      </Text>
                      <Text
                        style={{
                          ...type.body,
                          lineHeight: 28,
                          color: color.readerFg(),
                        }}
                      >
                        {data.accessibleText(content())}
                      </Text>
                    </View>
                  </Scroll>
                  <View
                    style={{
                      ...row,
                      gap: space.sm,
                      padding: space.md,
                      borderTopWidth: 1,
                      borderTopColor: color.border(),
                      backgroundColor: color.bg(),
                    }}
                  >
                    <Button
                      label="前の話"
                      variant="outline"
                      size="sm"
                      disabled={!canPrevEpisode()}
                      onPress={() => moveEpisode(-1)}
                      style={flex1}
                    />
                    <Button
                      label="次の話"
                      variant="outline"
                      size="sm"
                      disabled={!canNextEpisode()}
                      onPress={() => moveEpisode(1)}
                      style={flex1}
                    />
                    <Button
                      label="設定"
                      variant="outline"
                      size="sm"
                      onPress={() => nav.push({ name: "reader-settings" })}
                      style={flex1}
                    />
                    <Button
                      label="閉じる"
                      variant="outline"
                      size="sm"
                      onPress={() => nav.pop()}
                      style={flex1}
                    />
                  </View>
                </View>
              </If>
              <If when={!sr() && !pageFlip()}>
                <View
                  style={flex1}
                  onLayout={(e) => {
                    widthSig.set(e.bounds.size.width);
                    heightSig.set(e.bounds.size.height);
                  }}
                  onTouchStartCapture={handleTouchStart}
                  onTouchEndCapture={handleTouchEnd}
                >
                  <If when={vertical() && layout().pages.length > 0}>
                    <Scroll
                      horizontal
                      style={flex1}
                      contentOffset={{ x: scrollRoom() * (1 - untracked(read)) }}
                      onScroll={(e) => scrolledTo(e.offset.x)}
                    >
                      {scrolledText()}
                    </Scroll>
                  </If>
                  <If when={!vertical() && layout().pages.length > 0}>
                    <Scroll
                      style={flex1}
                      contentOffset={{ y: scrollRoom() * untracked(read) }}
                      onScroll={(e) => scrolledTo(e.offset.y)}
                    >
                      {scrolledText()}
                    </Scroll>
                  </If>
                </View>
              </If>
              <If when={!sr() && vertical() && pageFlip()}>
                <Canvas
                  style={flex1}
                  accessible
                  accessibilityLabel={canvasLabel()}
                  accessibilityActions={canvasActions}
                  onAccessibilityAction={(e) => handleAccessibilityAction(e.actionName)}
                  onLayout={(e) => {
                    widthSig.set(e.bounds.size.width);
                    heightSig.set(e.bounds.size.height);
                  }}
                  onPress={(e) => handleTap(e.position.x, widthSig())}
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                  draw={(cx, { width, height }) => {
                    cx.fillStyle = token("reader-background");
                    cx.fillRect(0, 0, width, height);
                    const lay = layout();
                    const idx = safePage();
                    const ops = lay.pages[idx] ?? [];
                    cx.save();
                    cx.translate(16, 16);
                    drawOps(cx, ops, 0, 0);
                    cx.restore();
                  }}
                />
              </If>
              <If when={fallback() !== null}>
                <View
                  style={{
                    pointerEvents: "none",
                    position: "absolute",
                    top: 0,
                    paddingTop: `calc(env(safe-area-inset-top) + ${space.sm}px)`,
                    left: insets().left + space.sm,
                    right: insets().right + space.sm,
                    alignItems: "center",
                  }}
                >
                  <Text
                    role="status"
                    accessibilityLiveRegion="polite"
                    style={{
                      ...type.caption,
                      color: color.fg(),
                      backgroundColor: color.warningSubtle(),
                      borderRadius: radius.md(),
                      paddingHorizontal: space.md,
                      paddingVertical: space.xs,
                    }}
                  >
                    {fallback()}
                  </Text>
                </View>
              </If>
              <If when={!sr() && appbar() && pageFlip()}>
                <View
                  style={{
                    pointerEvents: "none",
                    position: "absolute",
                    bottom: insets().bottom + space.lg,
                    left: 0,
                    right: 0,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      ...type.caption,
                      fontWeight: 600,
                      color: color.fg(),
                      backgroundColor: color.popover(),
                      borderWidth: 1,
                      borderColor: color.border(),
                      borderRadius: radius.full(),
                      paddingHorizontal: space.md,
                      paddingVertical: space.xs,
                    }}
                  >
                    {`${safePage() + 1} / ${totalPages()}`}
                  </Text>
                </View>
              </If>
            </View>
          </If>
        </View>
        <If when={!sr() && appbar()}>
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              paddingTop: "env(safe-area-inset-top)", // Inside the page it has the header in it.
              backgroundColor: color.bg(),
              ...divider(),
            }}
          />
        </If>
      </View>
    </AppPage>
  );
}
