import {
  Clipboard,
  computed,
  createMotion,
  effect,
  List,
  reduceMotion,
  safeAreaInsets,
  signal,
  untracked,
  View,
  type ListRef,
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
import { Shelf } from "novelty-native";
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
import { toast } from "../ui/toasts";
import { Txt } from "../ui/Txt";
import { color, divider, flex1, motion, row, space, iconSize, tint } from "../ui/theme";
import {
  addToLibrary,
  deleteEpisodeBody,
  downloadEpisode,
  downloadNovel,
  downloadState,
  episodeKey,
  follow,
  leaveAt,
  leftHalfway,
  nav,
  nextPlace,
  removeFromLibrary,
  settings,
  titleKey,
  written,
  type Place,
} from "../store";

/** So many rows down, the place read to is not in sight from the top of the contents. */
const FAR = 10;

const styles = {
  episodeRow: (): ViewStyle => ({ ...row, ...divider(), backgroundColor: color.bg() }),
  episode: {
    ...row,
    ...flex1,
    alignItems: "baseline",
    gap: space.md,
    paddingHorizontal: space.page,
    paddingVertical: space.md,
  } as ViewStyle,
  /** Its icon stands where the text of other rows ends. */
  save: { paddingRight: space.sm } as ViewStyle,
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
    gap: space.md,
    paddingHorizontal: space.page,
    paddingBottom: space.md,
  }),
  /** Its text ends where the rows do, and the room to press makes the line no taller. */
  toPlace: { marginVertical: -space.md, marginRight: -space.sm } as ViewStyle,
  more: { alignItems: "center", padding: space.lg } as ViewStyle,
};

function EpisodeRow(props: {
  episode: data.EpisodeMeta;
  sharedKey: string;
  /** Before the one to read on from. */
  passed: boolean;
  next: boolean;
  /** Its text is on its way to be saved. */
  saving: boolean;
  /** It cannot be saved now. */
  offline: boolean;
  onDownload: () => void;
  onRemove: () => void;
  onRead: () => void;
}) {
  const saved = () => props.episode.isDownloaded === true;
  const title = () => data.episodeTitle(props.episode.index, props.episode.subtitle);
  return (
    <HoldMenu
      title={title()}
      trigger={
        <View testID={props.sharedKey} sharedBounds={props.sharedKey} style={styles.episodeRow()}>
          <RowButton
            onPress={props.onRead}
            accessibilityLabel={`${title()}${props.next ? "、続き" : ""}${saved() ? "、保存済み" : ""}`}
            style={styles.episode}
          >
            <>
              <Txt weight={500} lines={2} tone={props.passed ? "muted" : "default"} style={flex1}>
                {title()}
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
          {saved() ? null : (
            <View style={styles.save}>
              <IconButton
                icon={DownloadSimple}
                label={`${title()}を保存`}
                disabled={props.saving || props.offline}
                onPress={props.onDownload}
              />
            </View>
          )}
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
}) {
  const insets = safeAreaInsets();
  const storyExpanded = signal(false);
  const offline = () => settings().isOfflineMode;
  /** The title comes in alone, while the page below is still seen: nothing shows through the rest. */
  const rest = createMotion({
    enter: { keyframes: [{ opacity: 0 }, { opacity: 1 }] },
    delay: 120,
    duration: motion.instant,
  });

  const refresh = computed(async () => {
    const work = { source: props.source, workId: props.workId };
    if (untracked(offline)) return null;
    try {
      await Shelf.refresh(work.source, work.workId);
      return null;
    } catch (e) {
      return data.toAppError(e, "最新の作品情報を取得できませんでした");
    } finally {
      written("library", "history", work);
    }
  });

  /** The reader covers this page: what is written meanwhile is asked for once, on the way back. */
  const covered = computed(() => nav.routes().at(-1)?.name === "reader");
  let known: data.Work | undefined;
  const detail = computed(async () => {
    if (covered() && known) return known;
    follow(props);
    known = await Shelf.work(props.source, props.workId);
    return known;
  });

  const loadMoreEpisodes = async () => {
    if (untracked(offline)) return;
    try {
      await Shelf.more(props.source, props.workId);
      written(props);
    } catch (e) {
      await showError(data.toAppError(e, "目次の続きを取得できませんでした"));
    }
  };

  let list: ListRef | undefined;
  /** The contents up to the place read to are on their way. */
  const arriving = signal(false);
  const rowOf = (episode: number) => episodes().findIndex((e) => e.index === episode);
  /** From the head of the contents to where the user stopped, however far that is. */
  const goToPlace = async () => {
    const episode = place()?.episode ?? 1;
    if (rowOf(episode) < 0) {
      arriving.set(true);
      try {
        await Shelf.contents(props.source, props.workId, episode);
        known = await Shelf.work(props.source, props.workId);
        detail.mutate(known);
      } catch (e) {
        await showError(data.toAppError(e, "目次の続きを取得できませんでした"));
      } finally {
        arriving.set(false);
      }
    }
    const index = rowOf(episode);
    if (index < 0) return;
    // The rows of the last stretch alone: more pass by faster than they are drawn.
    list?.scrollToIndex({ index: Math.max(0, index - FAR), viewPosition: 0.3, animated: false });
    requestAnimationFrame(() =>
      list?.scrollToIndex({ index, viewPosition: 0.3, animated: !reduceMotion() }),
    );
  };

  const toggleLibrary = async () => {
    const d = detail();
    const work = novel();
    if (!d || !work) return;
    if (!d.inLibrary) {
      try {
        await addToLibrary(work);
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
      await removeFromLibrary(props, false);
      toast("ライブラリから削除しました");
    } catch (e) {
      await showError(data.toAppError(e, "ライブラリから削除できませんでした"));
    }
  };

  const downloadAll = async () => {
    const work = novel();
    if (!work) return;
    if (untracked(offline)) {
      toast("オフラインモード中は保存できません", "error");
      return;
    }
    try {
      const failures = await downloadNovel(work);
      if (failures === null) return;
      if (failures > 0) {
        await showError({
          title: "一部の話を保存できませんでした",
          message: `${failures}話を保存できませんでした。`,
        });
      }
      if (!(await Shelf.work(props.source, props.workId)).inLibrary) {
        const add = await confirmAction({
          title: "ライブラリに追加しますか？",
          description: `「${work.title ?? work.workId}」をライブラリに追加します。`,
          confirmLabel: "追加",
        });
        if (add) await addToLibrary(work);
      }
    } catch (e) {
      await showError(data.toAppError(e, "保存できませんでした"));
    }
  };

  /** The episodes that are being saved one by one. */
  const savingOnes = signal<ReadonlySet<number>>(new Set());
  const downloadOne = async (episode: number) => {
    if (untracked(offline)) {
      toast("オフラインモード中は保存できません", "error");
      return;
    }
    savingOnes.update((old) => new Set([...old, episode]));
    try {
      if (!(await downloadEpisode(props, episode))) {
        await showError({
          title: "この話を保存できませんでした",
          message: "時間をおいて再度お試しください。",
        });
      }
    } catch (e) {
      await showError(data.toAppError(e, "保存できませんでした"));
    } finally {
      savingOnes.update((old) => new Set([...old].filter((it) => it !== episode)));
    }
  };

  const removeOne = async (episode: number) => {
    if (untracked(offline)) {
      toast("オフラインモード中は削除できません", "error");
      return;
    }
    try {
      await deleteEpisodeBody(props, episode);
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

  const novel = () => detail()?.novel ?? null;
  const title = () => novel()?.title ?? props.title;
  const isShort = () => novel()?.novelType === 2;
  const totalEpisodes = () => novel()?.generalAllNo ?? 0;
  const episodes = () => detail()?.episodes ?? [];
  /** The first episode the contents lack; the start of them comes by itself. */
  const missing = () => (episodes().length === 0 && refreshPending() ? null : detail()?.missing);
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
  /** The place read to is out of sight from the head of the contents. */
  const placeIsFar = () => {
    const index = rowOf(place()?.episode ?? 1);
    return place() !== null && (index < 0 || index >= FAR);
  };
  const isNext = (e: data.EpisodeMeta) => e.index === place()?.episode;
  const scrolled = signal(0);
  const progress = () => downloadState(props.source, props.workId);
  const saving = () => progress()?.isDownloading === true;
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
              novel() !== null
                ? "最新の作品情報を取得できませんでした。保存済みの情報を表示しています。"
                : (refreshError()?.message ?? "")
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

  /** The episode the button opens is at hand before it is pressed. */
  const first = computed(() => {
    if (novel() === null || refreshPending() || refreshError() || offline()) return null;
    return place()?.episode ?? 1;
  });
  effect(() => {
    const episode = first();
    if (episode !== null) void Shelf.ahead(props.source, props.workId, episode);
  });

  /** A short story that was read is read again from its start; one left on the way is read on. */
  const again = computed(() => {
    nav.routes();
    return isShort() && place() !== null && !leftHalfway(props);
  });
  const readLabel = () => {
    if (again()) return "もう一度読む";
    return place() ? "続きから読む" : "はじめから読む";
  };
  const readOn = () => {
    if (again()) leaveAt(props, 1, 0);
    read(isShort() ? 1 : (place()?.episode ?? 1), props.place);
  };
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
          label={readLabel()}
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
          title={refreshError()?.title ?? "作品が見つかりませんでした"}
          description={refreshError()?.message ?? "作品が削除されたか、URL が正しくありません。"}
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
          ref={(it: ListRef) => {
            list = it;
          }}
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
                  {placeIsFar() ? (
                    <Button
                      label={arriving() ? "読み込み中…" : "続きへ"}
                      variant="text"
                      disabled={arriving()}
                      style={styles.toPlace}
                      onPress={() => {
                        void goToPlace();
                      }}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          }
          footer={
            missing() ? (
              <View style={styles.more}>
                <Button
                  label={`${missing()}話以降を表示`}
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
                saving={savingOnes().has(e().index)}
                offline={offline()}
                onDownload={() => {
                  void downloadOne(e().index);
                }}
                onRemove={() => {
                  void removeOne(e().index);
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
