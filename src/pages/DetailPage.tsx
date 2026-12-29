import {
  Clipboard,
  computed,
  createMotion,
  effect,
  List,
  safeAreaInsets,
  signal,
  untracked,
  View,
  type ViewStyle,
} from "nsh";
import {
  BookOpen,
  Copy,
  DownloadSimple,
  Heart,
  HeartFill,
  Trash,
  WarningCircle,
  X,
} from "nsh-icon-phosphor";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { ReadButton } from "../components/ReadButton";
import { Button, IconButton } from "../ui/Button";
import { RowButton } from "../ui/RowButton";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "nsh-icon";
import { Loading } from "../ui/Loading";
import { HoldMenu, MenuItem } from "../ui/Menu";
import { ProgressBar } from "../ui/ProgressBar";
import { Notice } from "../ui/Rows";
import { Txt } from "../ui/Txt";
import { color, divider, flex1, motion, row, space, iconSize, tint } from "../ui/theme";
import {
  addNovelToLibrary,
  deleteEpisodeBody,
  downloadEpisode,
  downloadNovel,
  downloadState,
  downloadsRevision,
  episodeKey,
  historyRevision,
  invalidateDownloads,
  invalidateLibrary,
  libraryRevision,
  nav,
  nextPlace,
  removeNovelFromLibrary,
  settings,
  titleKey,
  toast,
  type Place,
} from "../store";

const styles = {
  episodeRow: (): ViewStyle => ({ ...divider(), backgroundColor: color.bg() }),
  episode: {
    ...row,
    alignItems: "baseline",
    gap: space.md,
    paddingHorizontal: space.page,
    paddingVertical: space.md,
  } as ViewStyle,
  actions: (): ViewStyle => ({ ...row, ...divider() }),
  action: {
    ...row,
    ...flex1,
    justifyContent: "center",
    gap: space.sm,
    minHeight: 56,
  } as ViewStyle,
  between: (): ViewStyle => ({ width: 1, height: space.xl, backgroundColor: color.border() }),
  /** The name starts where the title does; the room to press reaches past it. */
  writer: { alignItems: "flex-start", marginLeft: -space.sm } as ViewStyle,
  unfold: { alignItems: "flex-end", marginRight: -space.sm } as ViewStyle,
  group: { gap: space.xs } as ViewStyle,
  about: { gap: space.xl, padding: space.page } as ViewStyle,
  head: {
    gap: space.xs,
    paddingHorizontal: space.page,
    paddingTop: space.sm,
    paddingBottom: space.lg,
  } as ViewStyle,
  contents: (): ViewStyle => ({
    ...row,
    ...divider(),
    alignItems: "baseline",
    paddingHorizontal: space.page,
    paddingBottom: space.md,
  }),
  more: { alignItems: "center", padding: space.lg } as ViewStyle,
};

function EpisodeRow(props: {
  episode: data.EpisodeMeta;
  sharedKey: string;
  /** Before the one to read on from. */
  passed: boolean;
  next: boolean;
  onDownload: () => void;
  onRemove: () => void;
  onRead: () => void;
}) {
  const saved = () => props.episode.isDownloaded === true;
  return (
    <HoldMenu
      trigger={
        <View testID={props.sharedKey} sharedBounds={props.sharedKey} style={styles.episodeRow()}>
          <RowButton
            onPress={props.onRead}
            accessibilityLabel={`${data.episodeTitle(props.episode.index, props.episode.subtitle)}${props.next ? "、続き" : ""}${saved() ? "、保存済み" : ""}`}
            style={styles.episode}
          >
            <>
              <Txt weight={500} lines={2} tone={props.passed ? "muted" : "default"} style={flex1}>
                {data.episodeTitle(props.episode.index, props.episode.subtitle)}
              </Txt>
              {props.next ? (
                <Txt kind="small" weight={600}>
                  続き
                </Txt>
              ) : null}
              {saved() ? (
                <Txt kind="small" tone="muted">
                  保存済み
                </Txt>
              ) : null}
            </>
          </RowButton>
        </View>
      }
    >
      <If when={saved()}>
        <MenuItem label="保存済みの本文を削除" icon={Trash} destructive onSelect={props.onRemove} />
      </If>
      <If when={!saved()}>
        <MenuItem label="保存" icon={DownloadSimple} onSelect={props.onDownload} />
      </If>
      <MenuItem label="読む" icon={BookOpen} onSelect={props.onRead} />
    </HoldMenu>
  );
}

/** One of the two things to do with a work beside reading it. */
function WorkAction(props: {
  label: string;
  icon: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <RowButton
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityLabel={props.label}
      style={styles.action}
    >
      <>
        <Icon icon={props.icon} size={iconSize.sm} style={tint()} />
        <Txt kind="small" weight={600}>
          {props.label}
        </Txt>
      </>
    </RowButton>
  );
}

export function DetailPage(props: {
  source: data.Source;
  workId: string;
  title: string;
  place: Place;
  /** What is known before anything is read. */
  novel?: data.Novel;
}) {
  const insets = safeAreaInsets();
  const storyExpanded = signal(false);
  /** The title comes in alone, while the page below is still seen: nothing shows through the rest. */
  const rest = createMotion({
    enter: { keyframes: [{ opacity: 0 }, { opacity: 1 }] },
    delay: 120,
    duration: motion.instant,
  });

  const refresh = computed(async () => {
    const src = props.source;
    const wid = props.workId;
    const offline = untracked(() => settings().isOfflineMode);
    if (offline) return null;
    try {
      const known = props.novel;
      const asked = data.fetchNovelInfo(src, wid);
      // The contents wait for it only when nothing tells a short story yet.
      const contents = known
        ? data.fetchTocPage(src, wid, 1, known)
        : asked.then((info) => data.fetchTocPage(src, wid, 1, info));
      contents.catch(() => undefined); // It is waited for below, unless the work itself failed.
      await data.saveNovelInfo(await asked);
      const toc = await contents;
      if (toc.length) await data.saveToc(src, wid, toc);
      invalidateLibrary();
      return null;
    } catch (e) {
      if (e instanceof data.NotFoundError) {
        await data.markPrivate(src, wid);
        invalidateLibrary();
        return null;
      }
      const cached = await data.novelDetail(src, wid);
      return {
        error: data.toAppError(e, "最新の作品情報を取得できませんでした"),
        hasCache: cached.novel !== null,
      };
    }
  });

  const detail = computed(async () => {
    libraryRevision();
    downloadsRevision();
    historyRevision(); // Where the user stopped.
    return await data.novelDetail(props.source, props.workId);
  });

  const loadMoreEpisodes = async () => {
    const offline = untrackedOffline();
    const d = detail();
    const total = d?.novel?.generalAllNo ?? 0;
    if (offline || !d || d.episodes.length >= total) return;
    const next = data.tocPageOf(data.firstMissing(d.episodes));
    try {
      const episodes = await data.fetchTocPage(props.source, props.workId, next, d.novel);
      if (episodes.length) await data.saveToc(props.source, props.workId, episodes);
      invalidateDownloads();
    } catch (e) {
      await showError(data.toAppError(e, "目次の続きを取得できませんでした"));
    }
  };

  const toggleLibrary = async () => {
    const d = detail();
    const work = novel();
    if (!d || !work) return;
    if (!d.inLibrary) {
      try {
        await addNovelToLibrary(work);
        toast("ライブラリに追加しました");
      } catch (e) {
        await showError(data.toAppError(e, "ライブラリに追加できませんでした"));
      }
      return;
    }
    const ok = await confirmAction({
      title: "ライブラリから削除",
      description: `「${work.title ?? "タイトルなし"}」をライブラリから削除します。保存済みの本文は残ります。`,
      confirmLabel: "削除",
      destructive: true,
    });
    if (!ok) return;
    try {
      await removeNovelFromLibrary(props.source, props.workId, false);
      toast("ライブラリから削除しました");
    } catch (e) {
      await showError(data.toAppError(e, "ライブラリから削除できませんでした"));
    }
  };

  const downloadAll = async () => {
    const work = novel();
    if (!work) return;
    if (untracked(() => settings().isOfflineMode)) {
      toast("オフラインモード中は保存できません", "error");
      return;
    }
    try {
      const result = await downloadNovel(work, episodes());
      invalidateDownloads();
      if (result.failures > 0) {
        await showError({
          title: "一部の話を保存できませんでした",
          message: `${result.failures}話を保存できませんでした。`,
        });
      }
      if (result.needsLibraryAddition) {
        const add = await confirmAction({
          title: "ライブラリに追加しますか？",
          description: `「${work.title ?? work.workId}」をライブラリに追加します。`,
          confirmLabel: "追加",
        });
        if (add) await addNovelToLibrary(work);
      }
    } catch (e) {
      await showError(data.toAppError(e, "保存できませんでした"));
    }
  };

  const downloadOne = async (ep: data.EpisodeMeta) => {
    if (untracked(() => settings().isOfflineMode)) {
      toast("オフラインモード中は保存できません", "error");
      return;
    }
    try {
      const ok = await downloadEpisode(props.source, props.workId, ep, novel());
      if (!ok) {
        await showError({
          title: "この話を保存できませんでした",
          message: "時間をおいて再度お試しください。",
        });
      }
    } catch (e) {
      await showError(data.toAppError(e, "保存できませんでした"));
    }
  };

  const removeOne = async (ep: data.EpisodeMeta) => {
    if (untracked(() => settings().isOfflineMode)) {
      toast("オフラインモード中は削除できません", "error");
      return;
    }
    try {
      await deleteEpisodeBody(props.source, props.workId, ep.index);
    } catch (e) {
      await showError(data.toAppError(e, "削除できませんでした"));
    }
  };

  const copyInfo = () => {
    const n = novel();
    if (!n) return;
    const url = data.buildWorkUrl(n.source, n.workId);
    Clipboard.writeText(`${n.title ?? ""}\n${url}`)
      .then(() => toast("コピーしました"))
      .catch((e) => {
        void showError(data.toAppError(e, "コピーできませんでした"));
      });
  };

  const novel = () => detail()?.novel ?? props.novel ?? null;
  const title = () => novel()?.title ?? props.title;
  const isShort = () => novel()?.novelType === 2;
  const totalEpisodes = () => novel()?.generalAllNo ?? 0;
  const episodes = () => detail()?.episodes ?? [];
  const hasMoreEpisodes = () =>
    !isShort() &&
    episodes().length < totalEpisodes() &&
    !(episodes().length === 0 && refreshPending());
  /** Where the user stopped; unset when nothing is read. */
  const place = computed(() => {
    nav.routes(); // Coming back from the reader, the place is another.
    const last = detail()?.lastReadEpisode;
    return last ? nextPlace(props, last, totalEpisodes()) : null;
  });
  const unread = () => {
    const d = detail();
    return d?.novel ? data.unreadCount(d.novel, d.lastReadEpisode) : 0;
  };
  const isNext = (e: data.EpisodeMeta) => e.index === place()?.episode;
  const scrolled = signal(0);
  const progress = () => downloadState(props.source, props.workId);
  const saving = () => progress()?.isDownloading === true;
  const offline = () => settings().isOfflineMode;
  const refreshPending = () => refresh() === undefined && refresh.loading();
  const refreshError = () => refresh() ?? null;
  const detailError = () =>
    detail.error() ? data.toAppError(detail.error(), "作品情報を読み込めませんでした") : null;

  const read = (episode: number, place?: Place) =>
    nav.push({
      name: "reader",
      source: props.source,
      workId: props.workId,
      episode,
      place,
    });

  const notices = () => {
    const isPrivate = detail()?.novel?.isPrivate === true;
    if (!isPrivate && !refreshError()) return null;
    return (
      <View>
        {isPrivate ? (
          <Notice text="この作品は非公開・削除されているため、新しいデータを取得できません。保存済みの情報を表示しています。" />
        ) : null}
        {refreshError() ? (
          <Notice
            text={
              refresh()?.hasCache === true
                ? "最新の作品情報を取得できませんでした。保存済みの情報を表示しています。"
                : (refresh()?.error.message ?? "")
            }
            retry={() => refresh.refetch()}
          />
        ) : null}
      </View>
    );
  };

  const byline = () => {
    const n = novel();
    if (!n) return null;
    return (
      <View style={styles.group}>
        {n.userId !== null && n.userId !== undefined ? (
          <View style={styles.writer}>
            <Button
              label={n.writer ?? "作者"}
              variant="text"
              onPress={() => nav.push({ name: "author", userId: n.userId as number })}
            />
          </View>
        ) : (
          <Txt tone="muted">{n.writer ?? ""}</Txt>
        )}
        <Txt kind="small" tone="muted">
          {[
            n.source === "narou" ? "なろう" : "カクヨム",
            data.statusLabel(n),
            isShort() ? "" : `全${totalEpisodes()}話`,
            data.metaText(n),
            refreshPending() ? "更新中…" : "",
          ]
            .filter((part) => part)
            .join("　")}
        </Txt>
      </View>
    );
  };

  /** The episode the button opens. */
  const first = computed(() => {
    if (isShort()) return { index: 1 };
    const index = place()?.episode ?? 1;
    return episodes().find((e) => e.index === index);
  });
  effect(() => {
    const episode = first();
    if (!episode || refreshPending() || offline()) return;
    untracked(() => {
      data
        .fetchAhead(props.source, props.workId, episode, novel())
        .catch((e: unknown) => console.log("not fetched ahead", e));
    });
  });

  const readOn = () => read(isShort() ? 1 : (place()?.episode ?? 1), props.place);
  const nextTitle = () => {
    const index = place()?.episode ?? 1;
    return data.episodeTitle(index, episodes().find((e) => e.index === index)?.subtitle);
  };

  const body = () => {
    const d = detail();
    const n = novel();
    if (!n) return null;
    return (
      <View>
        <ReadButton
          label={place() ? "続きから読む" : "はじめから読む"}
          episode={isShort() ? undefined : nextTitle()}
          onPress={readOn}
        />
        <View style={styles.actions()}>
          <WorkAction
            label={d?.inLibrary === true ? "ライブラリに追加済み" : "ライブラリに追加"}
            icon={d?.inLibrary === true ? HeartFill : Heart}
            onPress={() => {
              void toggleLibrary();
            }}
          />
          <View style={styles.between()} />
          <WorkAction
            label={saving() ? "保存を停止" : "すべて保存"}
            icon={saving() ? X : DownloadSimple}
            disabled={offline() && !saving()}
            onPress={() => {
              if (saving()) {
                progress()?.stop();
                toast("保存を停止しました。保存済みの話は残ります");
              } else {
                void downloadAll();
              }
            }}
          />
        </View>
        <View style={styles.about}>
          {offline() ? (
            <Txt kind="small" tone="muted">
              オフラインモード中は保存できません
            </Txt>
          ) : null}
          {progress() ? (
            <View style={styles.group}>
              <ProgressBar
                value={
                  (progress()?.total ?? 0) > 0
                    ? ((progress()?.current ?? 0) / (progress()?.total ?? 1)) * 100
                    : 0
                }
                label="保存の進み具合"
              />
              <Txt kind="small" tone="muted">
                {`${progress()?.total ?? 0}話中${progress()?.current ?? 0}話`}
              </Txt>
              {progress()?.error ? (
                <Txt
                  role="alert"
                  accessibilityLiveRegion="assertive"
                  kind="small"
                  tone="destructive"
                >
                  {progress()?.error}
                </Txt>
              ) : null}
            </View>
          ) : null}
          {n.story ? (
            <View style={styles.group}>
              <Txt lines={isShort() || storyExpanded() ? undefined : 5} kind="prose">
                {n.story}
              </Txt>
              {!isShort() ? (
                <View style={styles.unfold}>
                  <Button
                    label={storyExpanded() ? "閉じる" : "すべて表示"}
                    variant="text"
                    onPress={() => storyExpanded.set(!storyExpanded())}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          {n.keyword ? (
            <Txt kind="small" tone="muted">
              {n.keyword
                .split(" ")
                .filter((k) => k.length > 0)
                .join("　")}
            </Txt>
          ) : null}
        </View>
      </View>
    );
  };

  /** Made anew for each header that shows it: one element is in one place only. */
  const headerRight = () => <IconButton icon={Copy} label="作品情報をコピー" onPress={copyInfo} />;

  const ready = () => detailError() === null && novel() !== null;
  const initialLoading = () =>
    detailError() === null && !ready() && (detail.loading() || refreshPending());

  return (
    <AppPage
      title={title()}
      // The page starts with its title; the bar repeats it once that is out of sight.
      headerTitle={
        <Txt
          accessibilityElementsHidden={scrolled() < 96}
          lines={1}
          style={{
            opacity: scrolled() < 96 ? 0 : 1,
            transitionProperty: "opacity",
            transitionDuration: motion.fast,
          }}
        >
          {title()}
        </Txt>
      }
      headerRight={headerRight()}
      shared
    >
      <If when={detailError() !== null}>
        <EmptyState
          icon={WarningCircle}
          title={detailError()?.title ?? "エラーが発生しました"}
          description={detailError()?.message ?? ""}
          action={<Button label="再試行" variant="outline" onPress={() => detail.refetch()} />}
        />
      </If>
      <If when={detailError() === null && !ready() && !initialLoading()}>
        <EmptyState
          icon={WarningCircle}
          title={refreshError()?.error.title ?? "作品が見つかりませんでした"}
          description={
            refreshError()?.error.message ?? "作品が削除されたか、URL が正しくありません。"
          }
          action={
            refreshError() ? (
              <Button label="再試行" variant="outline" onPress={() => refresh.refetch()} />
            ) : undefined
          }
        />
      </If>
      <If when={ready() || initialLoading()}>
        <List
          each={isShort() ? [] : episodes()}
          keyExtractor={(e: data.EpisodeMeta) => `${e.index}`}
          estimatedItemSize={64}
          style={flex1}
          contentStyle={{ paddingBottom: insets().bottom + space.xl }}
          onScroll={(e) => scrolled.set(e.offset.y)}
          header={
            <View>
              <View style={styles.head}>
                <View style={styles.group}>
                  {/* There from the first frame, before the page has loaded: the title lands here. */}
                  <Txt
                    testID={titleKey(props, props.place)}
                    sharedBounds={titleKey(props, props.place)}
                    kind="headline"
                    lines={5}
                  >
                    {title()}
                  </Txt>
                  <View style={{ opacity: rest.opacity }}>{byline()}</View>
                </View>
              </View>
              <View style={{ opacity: rest.opacity }}>
                {notices()}
                {body()}
              </View>
              {initialLoading() ? <Loading /> : null}
              {ready() && !isShort() ? (
                <View style={[styles.contents(), { opacity: rest.opacity }]}>
                  <Txt role="header" accessibilityLevel={2} weight={600} style={flex1}>
                    目次
                  </Txt>
                  {unread() > 0 ? (
                    <Txt kind="small" tone="muted">
                      {`未読${unread()}話`}
                    </Txt>
                  ) : null}
                </View>
              ) : null}
            </View>
          }
          footer={
            hasMoreEpisodes() ? (
              <View style={styles.more}>
                <Button
                  label={`${data.firstMissing(episodes())}話以降を表示`}
                  variant="outline"
                  onPress={() => {
                    void loadMoreEpisodes();
                  }}
                />
              </View>
            ) : null
          }
        >
          {(e: () => data.EpisodeMeta) => (
            <View style={{ opacity: rest.opacity }}>
              <EpisodeRow
                episode={e()}
                sharedKey={episodeKey(props, e().index)}
                passed={e().index < (place()?.episode ?? 1)}
                next={isNext(e())}
                onDownload={() => {
                  void downloadOne(e());
                }}
                onRemove={() => {
                  void removeOne(e());
                }}
                onRead={() => read(e().index)}
              />
            </View>
          )}
        </List>
      </If>
    </AppPage>
  );
}

function untrackedOffline(): boolean {
  return untracked(() => settings().isOfflineMode);
}
