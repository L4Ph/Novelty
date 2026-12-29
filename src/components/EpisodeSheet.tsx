import {
  Canvas,
  computed,
  reduceMotion,
  safeAreaInsets,
  screenReaderEnabled,
  Scroll,
  untracked,
  View,
  type CanvasRenderingContext2D,
  type JSX,
  type ScrollRef,
  type Signal,
  type ViewStyle,
} from "nsh";
import { BookOpen, WarningCircle } from "nsh-icon-phosphor";
import { Typesetter } from "novelty-native";
import GenEiKoburi from "../../assets/fonts/GenEiKoburiMin6-R.ttf";
import * as data from "../data";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { Txt } from "../ui/Txt";
import { color, flex1, middle, popup, radius, row, screen as page, space } from "../ui/theme";
import { nav, settings, type EpisodeText } from "../store";

const styles = {
  paper: (top: number): ViewStyle => ({
    ...page(),
    paddingLeft: "env(safe-area-inset-left)",
    paddingRight: "env(safe-area-inset-right)",
    paddingTop: top,
    paddingBottom: "env(safe-area-inset-bottom)",
  }),
  pair: { ...row, gap: space.sm } as ViewStyle,
  spoken: { gap: space.lg, padding: space.page } as ViewStyle,
  /** Lies on the paper. */
  pill: (): ViewStyle => ({
    ...popup(),
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  }),
  onPaper: { pointerEvents: "none", position: "absolute", alignItems: "center" } as ViewStyle,
};

interface TextOp {
  text: string;
  x: number;
  y: number;
  size: number;
  rotate?: boolean;
  scale?: number;
  boxWidth?: number;
}

interface Extent {
  contentWidth: number;
  contentHeight: number;
  pages: number;
}

export interface Size {
  width: number;
  height: number;
}

/** What a sheet can be asked to do from around it. */
export interface SheetControl {
  turnPage: (delta: 1 | -1) => void;
}

/** One episode on its paper: columns to the left, rows down, or pages. */
export function EpisodeSheet(props: {
  title: string;
  /** Its text, once it is there. */
  text: EpisodeText | undefined;
  /** It is on its way. */
  coming: boolean;
  onRetry: () => void;
  /** How much of it is read, 0 to 1. */
  read: Signal<number>;
  /** The top of the paper. */
  top: number;
  /** The room for text on any of the sheets: known from one, the next is set before it shows. */
  room: Signal<Size>;
  /** The number of the page shows. */
  numbered: boolean;
  actions: { name: string; label: string }[];
  onAction: (name: string) => void;
  /** `x` is from the paper's left edge. */
  onTap: (x: number, width: number) => void;
  control: (control: SheetControl) => void;
  /** Stays below the text a screen reader reads. */
  footer: () => JSX.Element;
}) {
  const width = () => props.room().width;
  const height = () => props.room().height;
  const insets = safeAreaInsets();
  const sr = screenReaderEnabled;
  const vertical = () => settings().isVertical;
  const paged = () => settings().isVertical && settings().isPageFlip;
  let scroll: ScrollRef | undefined;

  const content = () => props.text?.content ?? "";
  const error = () => props.text?.error ?? null;
  const fallback = () => props.text?.fallback ?? null;

  const setting = computed(() => {
    const st = settings();
    return [
      st.fontSize,
      st.lineHeight,
      Math.max(1, width() - 32),
      st.isVertical ? Math.max(1, height() - 32) : 0,
      st.isVertical,
      st.isRubyEnabled,
      st.isVertical && st.isPageFlip,
    ] as const;
  });
  const extent = computed((): Extent | null =>
    content() && width() > 0 && height() > 0
      ? (JSON.parse(Typesetter.extent(content(), ...setting())) as Extent)
      : null,
  );
  const pages = () => Math.max(1, extent()?.pages ?? 1);
  const pageAt = computed(() => Math.round(props.read() * (pages() - 1)));

  const screen = () => (vertical() ? width() : height());
  const textLength = () => {
    if (paged()) return pages() * screen();
    return Math.max(
      screen(),
      (vertical() ? (extent()?.contentWidth ?? 0) : (extent()?.contentHeight ?? 0)) + 32,
    );
  };
  const room = () => textLength() - screen();
  const scrolledTo = (offset: number) => {
    const passed = vertical() ? room() - offset : offset;
    props.read.set(Math.max(0, Math.min(1, passed / Math.max(1, room()))));
  };

  props.control({
    turnPage: (delta) => {
      const next = pageAt() + delta;
      if (next < 0 || next >= pages()) return;
      scroll?.scrollTo({ x: room() - next * screen(), animated: !reduceMotion() });
    },
  });

  const drawOps = (cx: CanvasRenderingContext2D, ops: TextOp[], ox: number, oy: number) => {
    let size = 0;
    for (const op of ops) {
      if (op.size !== size) {
        size = op.size;
        cx.font = `${size}px ${GenEiKoburi}`;
      }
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

  /** Where the canvas starts: it has the screen before and two after, as a whole episode is too much to draw. */
  const canvasStart = computed(
    () => Math.max(0, Math.floor((props.read() * room()) / Math.max(1, screen())) - 1) * screen(),
  );
  /** What stands on the canvas: a whole episode is thousands of characters. */
  const seen = computed((): TextOp[][] => {
    const whole = extent();
    if (!whole) return [];
    const start = canvasStart();
    let from = start - 16;
    if (paged()) from = Math.round(start / Math.max(1, screen()));
    else if (vertical()) from = whole.contentWidth + 16 - start - 4 * screen();
    const to = from + 4 * (paged() ? 1 : screen());
    return JSON.parse(Typesetter.between(content(), ...setting(), from, to)) as TextOp[][];
  });
  const draw = (cx: CanvasRenderingContext2D, size: Size) => {
    cx.fillStyle = color.fg();
    cx.textAlign = "left";
    cx.textBaseline = "top";
    if (paged()) {
      seen().forEach((ops, i) => drawOps(cx, ops, size.width - (i + 1) * screen() + 16, 16));
      return;
    }
    const x = vertical() ? canvasStart() + size.width - (extent()?.contentWidth ?? 0) - 16 : 16;
    const y = vertical() ? 16 : 16 - canvasStart();
    drawOps(cx, seen()[0] ?? [], x, y);
  };

  const label = () =>
    paged() ? `${props.title}。ページ ${pageAt() + 1} / ${pages()}` : `${props.title}。本文`;

  const text = () => (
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
        accessibilityLabel={label()}
        accessibilityActions={props.actions}
        onAccessibilityAction={(e) => props.onAction(e.actionName)}
        onPress={(e) => props.onTap(e.pagePosition.x - insets().left, width())}
        draw={draw}
      />
    </View>
  );

  return (
    <View style={flex1}>
      <If when={props.coming && props.text === undefined}>
        <View style={middle}>
          <Loading label="本文を読み込み中…" />
        </View>
      </If>
      <If when={error() !== null}>
        <EmptyState
          icon={WarningCircle}
          title={error()?.title ?? "本文を読み込めませんでした"}
          description={error()?.message}
          action={
            <View style={styles.pair}>
              <Button label="再試行" variant="outline" onPress={() => props.onRetry()} />
              <Button label="戻る" variant="outline" onPress={() => nav.pop()} />
            </View>
          }
        />
      </If>
      <If when={props.text !== undefined && error() === null && content() === ""}>
        <EmptyState
          icon={BookOpen}
          title="本文がありません"
          description="この話には本文がありません。"
          action={<Button label="戻る" variant="outline" onPress={() => nav.pop()} />}
        />
      </If>
      <If when={error() === null && content() !== ""}>
        <View style={styles.paper(props.top)}>
          <If when={sr()}>
            <Scroll style={flex1}>
              <View style={styles.spoken}>
                <Txt role="header" accessibilityLevel={1} kind="title">
                  {props.title}
                </Txt>
                <Txt>{data.accessibleText(content())}</Txt>
              </View>
            </Scroll>
            {props.footer()}
          </If>
          <If when={!sr()}>
            <View
              style={flex1}
              onLayout={({ bounds: { size } }) => {
                const { width, height } = props.room();
                if (size.width !== width || size.height !== height) props.room.set(size);
              }}
            >
              <If when={vertical() && extent() !== null}>
                <Scroll
                  ref={(it: ScrollRef) => {
                    scroll = it;
                  }}
                  horizontal
                  scrollbar={!paged()}
                  pagingEnabled={paged()}
                  style={flex1}
                  contentOffset={{ x: room() * (1 - untracked(props.read)) }}
                  onScroll={(e) => scrolledTo(e.offset.x)}
                >
                  {text()}
                </Scroll>
              </If>
              <If when={!vertical() && extent() !== null}>
                <Scroll
                  style={flex1}
                  contentOffset={{ y: room() * untracked(props.read) }}
                  onScroll={(e) => scrolledTo(e.offset.y)}
                >
                  {text()}
                </Scroll>
              </If>
            </View>
          </If>
          <If when={fallback() !== null}>
            <View
              style={{
                ...styles.onPaper,
                top: 0,
                paddingTop: `calc(env(safe-area-inset-top) + ${space.sm}px)`,
                left: insets().left + space.sm,
                right: insets().right + space.sm,
              }}
            >
              <Txt
                role="status"
                accessibilityLiveRegion="polite"
                kind="small"
                style={styles.pill()}
              >
                {fallback()}
              </Txt>
            </View>
          </If>
          <If when={!sr() && props.numbered && paged()}>
            <View
              style={{
                ...styles.onPaper,
                bottom: insets().bottom + space.lg,
                left: 0,
                right: 0,
              }}
            >
              <Txt kind="small" weight={600} style={styles.pill()}>
                {`${pageAt() + 1} / ${pages()}`}
              </Txt>
            </View>
          </If>
        </View>
      </If>
    </View>
  );
}
