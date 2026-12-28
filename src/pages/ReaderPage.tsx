import {
  announce,
  Canvas,
  computed,
  createMotion,
  effect,
  linkedSignal,
  safeAreaInsets,
  Scroll,
  screenReaderEnabled,
  signal,
  Text,
  token,
  untracked,
  View,
  type CanvasRenderingContext2D,
} from "nsh";
import { Typesetter } from "novelty-native";
import GenEiKoburi from "../../assets/fonts/GenEiKoburiMin6-R.ttf";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { color, flex1, motion, radius, row, space, type } from "../ui/theme";
import { episodeKey, nav, recordReadingHistory, settings, titleKey, type Place } from "../store";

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
  const touch = { startX: 0, startY: 0, startOffset: 0, moved: false };

  const vertical = () => settings().isVertical;
  const pageFlip = () => settings().isVertical && settings().isPageFlip;
  const sr = screenReaderEnabled;
  const insets = safeAreaInsets();

  const loaded = computed(async () => {
    const src = props.source;
    const wid = props.workId;
    const ep = episode();
    const st = untracked(() => settings());
    const d = await data.novelDetail(src, wid);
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
      subtitle: meta.subtitle ?? "",
      content: hybrid,
      error,
      fallback,
    };
  });

  const content = () => loaded()?.content ?? "";
  const subtitle = () => loaded()?.subtitle ?? "";
  const error = () => loaded()?.error ?? null;
  const novel = () => loaded()?.novel ?? null;
  const episodes = () => loaded()?.episodes ?? [];
  const fallback = () => loaded()?.fallback ?? null;

  const page = linkedSignal(() => {
    episode();
    return 0;
  });
  const userScroll = linkedSignal<number | null>(() => {
    episode();
    return null;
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
  const safePage = computed(() => Math.min(page(), Math.max(0, layout().pages.length - 1)));
  const maxScroll = computed(() =>
    Math.max(0, layout().contentWidth - Math.max(1, widthSig() - 32)),
  );
  const safeScroll = computed(() =>
    Math.max(0, Math.min(maxScroll(), userScroll() ?? maxScroll())),
  );

  const title = () => {
    const n = novel();
    if (n?.novelType === 2) return n.title ?? props.workId;
    return data.episodeTitle(episode(), subtitle());
  };

  const episodeIndex = () => episodes().findIndex((e) => e.index === episode());
  const canPrevEpisode = () => episodeIndex() > 0;
  const canNextEpisode = () => {
    const idx = episodeIndex();
    return idx >= 0 && idx < episodes().length - 1;
  };

  const moveEpisode = (delta: number) => {
    const list = episodes();
    const idx = list.findIndex((e) => e.index === episode());
    if (idx < 0) return;
    const next = list[idx + delta];
    if (!next) return;
    const n = novel();
    let nextTitle = `第${next.index}話`;
    if (n?.novelType === 2) nextTitle = n.title ?? props.workId;
    else if (next.subtitle) nextTitle = `第${next.index}話 ${next.subtitle}`;
    announce(nextTitle);
    episodeDirection.set(delta);
    episode.set(next.index);
  };

  const turnPage = (delta: number) => {
    const next = safePage() + delta;
    if (next < 0 || next >= totalPages()) return;
    page.set(next);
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
    touch.startOffset = safeScroll();
    touch.moved = false;
  };

  const handleTouchMove = (e: { locationX: number; locationY: number }) => {
    const dx = e.locationX - touch.startX;
    const dy = e.locationY - touch.startY;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) touch.moved = true;
    if (vertical() && !pageFlip()) {
      const next = touch.startOffset - dx;
      userScroll.set(Math.max(0, Math.min(maxScroll(), next)));
    }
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

  const contentHeight = () => layout().contentHeight + 32;

  /** The paper is what the page was opened from: the work's title, or the row of the episode. */
  const paperKey = () =>
    props.place === undefined ? episodeKey(props, episode()) : titleKey(props, props.place);

  return (
    <AppPage
      title={title()}
      headerVisible={sr() ? false : appbar()}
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
          <If when={loaded() === undefined && loaded.loading()}>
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
              loaded() !== undefined && error() === null && content() === "" && !loaded.loading()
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
                paddingTop: "env(safe-area-inset-top)",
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
              <If when={!sr() && vertical() && !pageFlip()}>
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
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  draw={(cx, { width, height }) => {
                    cx.fillStyle = token("reader-background");
                    cx.fillRect(0, 0, width, height);
                    const lay = layout();
                    const ops = lay.pages[0] ?? [];
                    const offset = safeScroll();
                    cx.save();
                    cx.translate(16, 16);
                    for (const op of ops) {
                      const sx = op.x - offset;
                      if (sx > width + 100 || sx < -200) continue;
                      drawOps(cx, [{ ...op, x: sx }], 0, 0);
                    }
                    cx.restore();
                  }}
                />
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
              <If when={!sr() && !vertical()}>
                <View
                  style={flex1}
                  onTouchStartCapture={handleTouchStart}
                  onTouchEndCapture={handleTouchEnd}
                >
                  <Scroll style={flex1}>
                    <Canvas
                      style={{ width: "100%", height: contentHeight() }}
                      accessible
                      accessibilityLabel={canvasLabel()}
                      accessibilityActions={canvasActions}
                      onAccessibilityAction={(e) => handleAccessibilityAction(e.actionName)}
                      onLayout={(e) => {
                        widthSig.set(e.bounds.size.width);
                      }}
                      onPress={(e) => handleTap(e.position.x, widthSig())}
                      draw={(cx, { width, height }) => {
                        cx.fillStyle = token("reader-background");
                        cx.fillRect(0, 0, width, height);
                        const ops = layout().pages[0] ?? [];
                        cx.save();
                        cx.translate(16, 16);
                        drawOps(cx, ops, 0, 0);
                        cx.restore();
                      }}
                    />
                  </Scroll>
                </View>
              </If>
              <If when={fallback() !== null}>
                <View
                  style={{
                    pointerEvents: "none",
                    position: "absolute",
                    top: insets().top + space.sm,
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
      </View>
    </AppPage>
  );
}
