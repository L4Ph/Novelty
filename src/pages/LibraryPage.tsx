import { Canvas, computed, List, signal, Text, token, untracked, View, windowSize } from "nsh";
import { Button as BaseButton, ContextMenu } from "nsh/base";
import { Typesetter } from "novelty-native";
import { Disclosure } from "../ui/Disclosure";
import * as data from "../data";
import { NovelTile, type Count } from "../components/NovelTile";
import { ReadButton } from "../components/ReadButton";
import { drawOps, type LayoutResult } from "../components/setText";
import { SiteTabs } from "../components/SiteTabs";
import { Button, IconButton } from "../ui/Button";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { AppMenuItem, AppMenuSeparator } from "../ui/Menu";
import { SelectField } from "../ui/SelectField";
import { SwitchRow } from "../ui/SwitchRow";
import {
  color,
  divider,
  flex1,
  motion,
  popupSurface,
  row,
  screen,
  space,
  touchTarget,
  type,
} from "../ui/theme";
import {
  historyRevision,
  libraryRevision,
  nav,
  nextPlace,
  openWork,
  removeNovelFromLibrary,
  resumeWork,
  settings,
  titleKey,
  toast,
} from "../store";

async function confirmRemove(novel: data.Novel, deleteDownloads: boolean) {
  const title = novel.title ?? novel.workId;
  const ok = await confirmAction({
    title: "ライブラリから削除",
    description: deleteDownloads
      ? `「${title}」をライブラリから削除し、ダウンロード済みの本文も削除します。`
      : `「${title}」をライブラリから削除します。ダウンロード済みの本文は残ります。`,
    confirmLabel: deleteDownloads ? "削除" : "ライブラリから削除",
    destructive: deleteDownloads,
  });
  if (!ok) return;
  try {
    await removeNovelFromLibrary(novel.source, novel.workId, deleteDownloads);
    toast("ライブラリから削除しました");
  } catch (e) {
    await showError(data.toAppError(e, "ライブラリから削除できませんでした"));
  }
}

/** A row whose menu a held finger opens. */
function LibraryRow(props: { novel: data.Novel }) {
  const last = () => props.novel.lastEpisodeId ?? 0;
  const total = () => props.novel.generalAllNo ?? 0;
  const count = (): Count => {
    if (last() === 0) {
      return props.novel.novelType === 2
        ? { after: "短編" }
        : { before: "未読", value: total(), after: "話" };
    }
    if (last() < total()) return { before: "残り", value: total() - last(), after: "話" };
    return { after: props.novel.end === 1 ? "最新まで" : "読了" };
  };
  return (
    <ContextMenu
      popupStyle={popupSurface()}
      backdropStyle={{ backgroundColor: color.overlay() }}
      trigger={
        <NovelTile
          novel={props.novel}
          place="library"
          note={props.novel.writer ?? ""}
          count={count()}
        />
      }
    >
      <AppMenuItem
        label="ライブラリから削除"
        onSelect={() => {
          void confirmRemove(props.novel, false);
        }}
      />
      <AppMenuSeparator />
      <AppMenuItem
        label="ダウンロードも削除"
        destructive
        onSelect={() => {
          void confirmRemove(props.novel, true);
        }}
      />
    </ContextMenu>
  );
}

/** How tall the words to read on from stand, and how much of the width they take. */
const WORDS = { height: 176, share: 0.6 };

/** The words the user stopped at, on the one dark face of the page: a press reads on. */
function ReadOn(props: { novel: data.Novel; top: number }) {
  const place = computed(() => {
    nav.routes(); // Coming back from the reader, the place is another.
    return nextPlace(props.novel, props.novel.lastEpisodeId ?? 1, props.novel.generalAllNo);
  });
  const episode = computed(() => place().episode);
  const text = computed(async () => {
    const { source, workId, title } = props.novel;
    const index = episode();
    const st = untracked(() => settings());
    const d = await data.novelDetail(source, workId);
    const meta = d.episodes.find((e) => e.index === index) ?? { index };
    let body = "";
    try {
      body = (await data.loadEpisodeContent(source, workId, meta, d.novel, st)).hybrid;
    } catch (e) {
      console.log("no words to show", e); // The title stands in for them.
    }
    return {
      heading: d.novel?.novelType === 2 ? "短編" : data.episodeTitle(index, meta.subtitle),
      body: body === "" ? (title ?? "") : body,
    };
  });
  const width = () => Math.round((windowSize().width - space.page * 2) * WORDS.share);
  const page = computed(() => {
    const st = settings();
    const body = text()?.body;
    if (!body) return [];
    const { pages } = JSON.parse(
      Typesetter.layout(
        body,
        st.fontSize,
        st.lineHeight,
        width(),
        WORDS.height,
        true,
        st.isRubyEnabled,
        true,
      ),
    ) as LayoutResult;
    return pages[Math.min(pages.length - 1, Math.floor(place().read * pages.length))] ?? [];
  });
  const readOn = () => resumeWork({ ...props.novel, lastEpisodeId: episode() }, "resume");
  return (
    <View
      testID={titleKey(props.novel, "resume")}
      sharedBounds={titleKey(props.novel, "resume")}
      sharedResize="clip"
      style={{ backgroundColor: color.ink(), paddingTop: props.top }}
    >
      {/* Set as a page of a book is: the heading at the right, and the lines from there to the
          left. The button stays at the right, as every action does. */}
      <View
        style={{
          ...row,
          alignItems: "stretch",
          gap: space.lg,
          padding: space.page,
          paddingTop: space.lg,
        }}
      >
        <BaseButton
          onPress={readOn}
          accessibilityLabel={`続きを読む。${props.novel.title ?? "タイトルなし"}、${text()?.heading ?? ""}`}
          activeStyle={{ opacity: 0.6 }}
        >
          <Canvas
            style={{
              width: width(),
              height: WORDS.height,
              opacity: page().length > 0 ? 1 : 0,
              transitionProperty: "opacity",
              transitionDuration: motion.base,
            }}
            draw={(cx) => drawOps(cx, page(), token("ink-foreground"), 0, 0)}
          />
        </BaseButton>
        <View
          style={{
            ...flex1,
            gap: space.md,
            justifyContent: "space-between",
            alignItems: "flex-end",
          }}
        >
          <BaseButton
            onPress={() => openWork(props.novel, "library")}
            accessibilityLabel={`${props.novel.title ?? "タイトルなし"}。作品のページ`}
            style={{ gap: space.xs, minHeight: touchTarget, alignSelf: "stretch" }}
            activeStyle={{ opacity: 0.6 }}
          >
            <Text
              testID={titleKey(props.novel, "library")}
              sharedBounds={titleKey(props.novel, "library")}
              style={{ ...type.caption, color: color.inkMuted(), numberOfLines: 2 }}
            >
              {props.novel.title ?? "タイトルなし"}
            </Text>
            <Text style={{ ...type.name, color: color.onInk(), numberOfLines: 2 }}>
              {text()?.heading ?? ""}
            </Text>
          </BaseButton>
          <ReadButton label="続きを読む" onPress={readOn} />
        </View>
      </View>
    </View>
  );
}

export function LibraryPage(props: {
  /** The safe area above, which the dark face reaches into. */
  top: number;
  /** Whether the status bar lies on the dark face. */
  onInk: boolean;
  onInkChange: (over: boolean) => void;
  onOpenExplore?: () => void;
}) {
  const sourceFilter = signal("");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);

  const result = computed(async () => {
    libraryRevision();
    historyRevision();
    const src = sourceFilter();
    const ongoing = onlyOngoing();
    const genre = genreId();
    const all = await data.library();
    const filtered = all.filter((n) => {
      if (src !== "" && n.source !== src) return false;
      if (ongoing && n.end !== 1) return false;
      if (genre !== "" && n.genreId !== genre) return false;
      return true;
    });
    return { all, filtered };
  });

  const genres = computed(() => data.GENRES[(sourceFilter() || "narou") as data.Source]);

  const setSource = (value: string) => {
    sourceFilter.set(value);
    genreId.set("");
  };

  const view = () => result() ?? { all: [], filtered: [] };
  /** The work read last. */
  const reading = () =>
    view()
      .all.filter((n) => n.lastEpisodeId)
      .sort((a, b) => (b.viewedAt ?? 0) - (a.viewedAt ?? 0))
      .slice(0, 1);
  const rows = () => view().filtered.filter((n) => !reading().includes(n));
  const ink = { height: 0, scrolled: 0 };
  const moveInk = (moved: Partial<typeof ink>) => {
    Object.assign(ink, moved);
    props.onInkChange(ink.height - ink.scrolled > props.top / 2);
  };
  const error = () =>
    result.error() ? data.toAppError(result.error(), "ライブラリを読み込めませんでした") : null;

  return (
    <View style={screen()}>
      <List
        each={rows()}
        keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
        estimatedItemSize={92}
        style={{ flex: 1 }}
        contentStyle={{ paddingBottom: space.xxl }}
        onScroll={(e) => moveInk({ scrolled: e.offset.y })}
        header={
          <View>
            <View onLayout={(e) => moveInk({ height: e.bounds.size.height })}>
              {/* Kept, not made anew with each change: a new view of the same name moves from where
                  the old one was, and takes the home page above the one in front. */}
              <Each of={reading()} key="index">
                {(novel: () => data.Novel) => <ReadOn novel={novel()} top={props.top} />}
              </Each>
            </View>
            <View style={{ paddingTop: reading().length > 0 ? space.sm : props.top, ...divider() }}>
              <SiteTabs
                label="サイトで絞り込み"
                value={sourceFilter()}
                onChange={setSource}
                options={[
                  { value: "", label: "すべて" },
                  { value: "narou", label: "なろう" },
                  { value: "kakuyomu", label: "カクヨム" },
                ]}
              >
                <IconButton
                  icon="search"
                  label="検索"
                  onPress={() =>
                    nav.push({
                      name: "search",
                      query: { source: sourceFilter() === "kakuyomu" ? "kakuyomu" : "narou" },
                    })
                  }
                />
                <IconButton
                  icon="sliders-horizontal"
                  label="絞り込み"
                  selected={filterOpen()}
                  expanded={filterOpen()}
                  onPress={() => filterOpen.set(!filterOpen())}
                />
              </SiteTabs>
            </View>
            <Disclosure
              open={filterOpen()}
              content={
                <View
                  style={{
                    ...divider(),
                    gap: space.md,
                    paddingHorizontal: space.xs,
                    paddingBottom: space.lg,
                  }}
                >
                  <SwitchRow
                    title="連載中のみ"
                    checked={onlyOngoing()}
                    onChange={(checked) => onlyOngoing.set(checked)}
                  />
                  <View style={{ paddingHorizontal: space.lg }}>
                    <SelectField
                      label="ジャンル"
                      value={genreId()}
                      onChange={(value) => genreId.set(value)}
                      items={[
                        { value: "", title: "指定なし" },
                        ...genres().map((g) => ({ value: g.id, title: g.name })),
                      ]}
                    />
                  </View>
                  <View
                    style={{
                      ...row,
                      justifyContent: "flex-end",
                      gap: space.sm,
                      paddingHorizontal: space.lg,
                    }}
                  >
                    <Button
                      label="リセット"
                      variant="ghost"
                      onPress={() => {
                        onlyOngoing.set(false);
                        genreId.set("");
                      }}
                    />
                    <Button
                      label="閉じる"
                      variant="outline"
                      onPress={() => filterOpen.set(false)}
                    />
                  </View>
                </View>
              }
            />
            <If when={result() === undefined && result.loading()}>
              <Loading />
            </If>
            <If when={error() !== null}>
              <EmptyState
                icon="circle-alert"
                title={error()?.title ?? "エラーが発生しました"}
                description={error()?.message ?? ""}
                action={
                  <Button label="再試行" variant="outline" onPress={() => result.refetch()} />
                }
              />
            </If>
            <If when={result() !== undefined && !error() && view().filtered.length === 0}>
              <EmptyState
                icon="library"
                title={
                  view().all.length === 0
                    ? "ライブラリに小説がありません"
                    : "条件に一致する小説がありません"
                }
                description={
                  view().all.length === 0
                    ? "「見つける」から作品を追加してください。"
                    : "絞り込み条件を変えてください。"
                }
                action={
                  view().all.length === 0 && props.onOpenExplore ? (
                    <Button label="見つける" variant="outline" onPress={props.onOpenExplore} />
                  ) : undefined
                }
              />
            </If>
          </View>
        }
      >
        {(n: () => data.Novel) => <LibraryRow novel={n()} />}
      </List>
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: props.top,
          pointerEvents: "none",
          backgroundColor: props.onInk ? color.ink() : color.bg(),
        }}
      />
    </View>
  );
}
