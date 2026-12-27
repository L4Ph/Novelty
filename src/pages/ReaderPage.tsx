import { Canvas, computed, effect, linkedSignal, Scroll, signal, safeAreaInsets, Text, token, View, type CanvasRenderingContext2D, type JSX } from "nsh";
import { NavPage } from "nsh/base";
import { Typesetter } from "novelty-native";
import GenEiKoburi from "../../assets/fonts/GenEiKoburiMin6-R.ttf";
import * as data from "../data";
import { PageHeader } from "../components/PageHeader";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { color, flex1, screen } from "../ui/theme";
import { nav, recordReadingHistory, settings, toast } from "../store";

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

export function ReaderPage(props: { source: data.Source; workId: string; episode: number }) {
  const episode = signal(props.episode);
  const appbar = signal(false);
  const widthSig = signal(0);
  const heightSig = signal(0);
  const touch = { startX: 0, startY: 0, startOffset: 0, moved: false };

  const vertical = () => settings().isVertical;
  const pageFlip = () => settings().isVertical && settings().isPageFlip;

  const loaded = computed(async () => {
    const src = props.source;
    const wid = props.workId;
    const ep = episode();
    const st = settings();
    const d = await data.novelDetail(src, wid);
    const meta = d.episodes.find((e) => e.index === ep) ?? { index: ep };
    let hybrid = "";
    let errorMessage: string | null = null;
    try {
      const res = await data.loadEpisodeContent(src, wid, meta, d.novel, st);
      hybrid = res.hybrid;
      if (res.fallback) setTimeout(() => toast(res.fallback ?? ""), 0);
      if (!st.isIncognito) {
        try {
          await recordReadingHistory(src, wid, ep);
        } catch (e) {
          console.log("history failed", e);
        }
      }
    } catch (e) {
      errorMessage = String(e);
    }
    return {
      novel: d.novel,
      episodes: d.episodes,
      subtitle: meta.subtitle ?? "",
      content: hybrid,
      error: errorMessage,
    };
  });

  const content = () => loaded()?.content ?? "";
  const subtitle = () => loaded()?.subtitle ?? "";
  const error = () => loaded()?.error ?? null;
  const novel = () => loaded()?.novel ?? null;
  const episodes = () => loaded()?.episodes ?? [];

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
  const maxScroll = computed(() =>
    Math.max(0, layout().contentWidth - Math.max(1, widthSig() - 32)),
  );
  const scrollOffset = () => userScroll() ?? maxScroll();

  const title = () => {
    const n = novel();
    if (n?.novelType === 2) return n.title ?? props.workId;
    const sub = subtitle();
    return sub ? `第${episode()}話 ${sub}` : `第${episode()}話`;
  };

  const moveEpisode = (delta: number) => {
    const list = episodes();
    const idx = list.findIndex((e) => e.index === episode());
    if (idx < 0) return;
    const next = list[idx + delta];
    if (next) episode.set(next.index);
  };

  const turnPage = (delta: number) => {
    const next = page() + delta;
    if (next < 0 || next >= totalPages()) return;
    page.set(next);
  };

  const drawOps = (cx: CanvasRenderingContext2D, ops: TextOp[], ox: number, oy: number) => {
    cx.fillStyle = token("foreground");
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

  const handleTouch = (dx: number, dy: number) => {
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      appbar.set(!appbar());
      return;
    }
    if (vertical() && pageFlip()) {
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        turnPage(dx > 0 ? 1 : -1);
      } else if (Math.abs(dy) > 60) {
        moveEpisode(dy < 0 ? 1 : -1);
      }
      return;
    }
    if (vertical() && !pageFlip()) {
      if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx)) {
        moveEpisode(dy < 0 ? 1 : -1);
      }
      return;
    }
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
      moveEpisode(dx < 0 ? 1 : -1);
    }
  };

  const insets = safeAreaInsets();

  return (
    <NavPage
      title={title()}
      header={<PageHeader title={title()} />}
      headerTitle={
        <Text style={{ fontSize: 17, fontWeight: 600, color: color.fg() }}>{title()}</Text>
      }
      headerVisible={appbar()}
      headerStyle={{
        backgroundColor: color.bg(),
        color: color.fg(),
        tintColor: color.primary(),
      }}
      statusBar={{ hidden: !appbar() }}
      style={screen()}
    >
      <View style={flex1}>
        <If when={error() !== null}>
          <View style={flex1}>
            <EmptyState
              icon="circle-alert"
              title="本文を読み込めませんでした"
              description={error() ?? ""}
            />
            <View style={{ alignItems: "center", paddingBottom: 24 }}>
              <Button label="戻る" variant="outline" onPress={() => nav.pop()} />
            </View>
          </View>
        </If>
        <If when={error() === null && content() === ""}>
          <Loading label="本文を読み込み中…" />
        </If>
        <If when={error() === null && content() !== ""}>
          <View
            style={{
              ...flex1,
              backgroundColor: color.bg(),
              paddingTop: appbar() ? 0 : insets().top,
              paddingBottom: insets().bottom,
            }}
          >
            <If when={vertical() && !pageFlip()}>
              <Canvas
                style={flex1}
                onLayout={(e) => {
                  widthSig.set(e.bounds.size.width);
                  heightSig.set(e.bounds.size.height);
                }}
                onTouchStart={(e) => {
                  touch.startX = e.locationX;
                  touch.startY = e.locationY;
                  touch.startOffset = scrollOffset();
                  touch.moved = false;
                }}
                onTouchMove={(e) => {
                  touch.moved = true;
                  const dx = e.locationX - touch.startX;
                  const next = touch.startOffset - dx;
                  userScroll.set(Math.max(0, Math.min(maxScroll(), next)));
                }}
                onTouchEnd={(e) => {
                  const dx = e.locationX - touch.startX;
                  const dy = e.locationY - touch.startY;
                  if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx)) {
                    moveEpisode(dy < 0 ? 1 : -1);
                  } else if (!touch.moved) {
                    appbar.set(!appbar());
                  }
                }}
                draw={(cx, { width, height }) => {
                  cx.fillStyle = token("background");
                  cx.fillRect(0, 0, width, height);
                  const lay = layout();
                  const ops = lay.pages[0] ?? [];
                  const offset = scrollOffset();
                  cx.save();
                  cx.translate(0, 16);
                  for (const op of ops) {
                    const sx = op.x - offset;
                    if (sx > width + 100 || sx < -200) continue;
                    drawOps(cx, [{ ...op, x: sx }], 0, 0);
                  }
                  cx.restore();
                }}
              />
            </If>
            <If when={vertical() && pageFlip()}>
              <Canvas
                style={flex1}
                onLayout={(e) => {
                  widthSig.set(e.bounds.size.width);
                  heightSig.set(e.bounds.size.height);
                }}
                onTouchStart={(e) => {
                  touch.startX = e.locationX;
                  touch.startY = e.locationY;
                  touch.moved = false;
                }}
                onTouchEnd={(e) => {
                  handleTouch(e.locationX - touch.startX, e.locationY - touch.startY);
                }}
                draw={(cx, { width, height }) => {
                  cx.fillStyle = token("background");
                  cx.fillRect(0, 0, width, height);
                  const lay = layout();
                  const idx = Math.min(page(), Math.max(0, lay.pages.length - 1));
                  const ops = lay.pages[idx] ?? [];
                  cx.save();
                  cx.translate(16, 16);
                  drawOps(cx, ops, 0, 0);
                  cx.restore();
                }}
              />
            </If>
            <If when={!vertical()}>
              <Scroll style={flex1}>
                <Canvas
                  style={{ width: "100%", height: layout().contentHeight + 32 }}
                  onLayout={(e) => {
                    widthSig.set(e.bounds.size.width);
                  }}
                  onPress={() => appbar.set(!appbar())}
                  onTouchStart={(e) => {
                    touch.startX = e.locationX;
                    touch.startY = e.locationY;
                  }}
                  onTouchEnd={(e) => {
                    const dx = e.locationX - touch.startX;
                    const dy = e.locationY - touch.startY;
                    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                      moveEpisode(dx < 0 ? 1 : -1);
                    }
                  }}
                  draw={(cx, { width, height }) => {
                    cx.fillStyle = token("background");
                    cx.fillRect(0, 0, width, height);
                    const ops = layout().pages[0] ?? [];
                    cx.save();
                    cx.translate(16, 16);
                    drawOps(cx, ops, 0, 0);
                    cx.restore();
                  }}
                />
              </Scroll>
            </If>
          </View>
        </If>
      </View>
    </NavPage>
  );
}
