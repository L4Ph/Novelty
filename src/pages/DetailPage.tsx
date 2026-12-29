import {
  Clipboard,
  computed,
  createMotion,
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
  BarAction,
  Button,
  color,
  confirmAction,
  duration,
  EmptyState,
  flex1,
  HoldMenu,
  IconButton,
  Loading,
  MenuItem,
  Notice,
  ProgressBar,
  ReadButton,
  row,
  RowButton,
  SectionHeader,
  Separator,
  showError,
  space,
  toast,
  Txt,
} from "novelty-ui";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import {
  addToLibrary,
  contentsUpTo,
  episodeKey,
  forgetEpisode,
  knowWork,
  leaveAt,
  leftHalfway,
  moreContents,
  nav,
  nextPlace,
  refreshWork,
  removeFromLibrary,
  saveEpisode,
  saveWork,
  savingOf,
  settings,
  stopSaving,
  titleKey,
  workOf,
  type Place,
} from "../store";

/** So many rows down, the place read to is not in sight from the top of the contents. */
const FAR = 10;

const styles = {
  episodeRow: (): ViewStyle => ({ ...row, backgroundColor: color.bg() }),
  episode: {
    ...row,
    alignItems: "baseline",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  } satisfies ViewStyle,
  /** Its icon stands where the text of other rows ends. */
  save: { paddingRight: space.sm } satisfies ViewStyle,
  read: { marginHorizontal: space.lg },
  actions: {
    ...row,
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  } satisfies ViewStyle,
  /** The name starts where the title does; the room to press reaches past it. */
  writer: { alignItems: "flex-start", marginLeft: -space.sm } satisfies ViewStyle,
  unfold: { alignItems: "flex-end", marginRight: -space.sm } satisfies ViewStyle,
  group: { gap: space.xs } satisfies ViewStyle,
  about: { gap: space.lg, padding: space.lg, paddingBottom: space.md } satisfies ViewStyle,
  head: {
    gap: space.xs,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.lg,
  } satisfies ViewStyle,
  contents: {
    ...row,
    alignItems: "baseline",
    gap: space.md,
    paddingRight: space.lg,
  } satisfies ViewStyle,
  /** Its text ends where the rows do, and the room to press makes the line no taller. */
  toPlace: { marginVertical: -space.md, marginRight: -space.sm } satisfies ViewStyle,
  more: { alignItems: "center", padding: space.md } satisfies ViewStyle,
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
            label={`${title()}${props.next ? "、続きから" : ""}${saved() ? "、保存済み" : ""}`}
            style={flex1}
          >
            <View style={styles.episode}>
              <Txt
                weight="medium"
                lines={2}
                tone={props.passed ? "muted" : "default"}
                style={flex1}
              >
                {title()}
              </Txt>
              {props.next ? (
                <Txt kind="small" weight="semibold">
                  続きから
                </Txt>
              ) : null}
              {saved() ? (
                <Txt kind="small" tone="muted">
                  保存済み
                </Txt>
              ) : null}
            </View>
          </RowButton>
          {saved() ? null : (
            <View style={styles.save}>
              <IconButton
                icon="downloadSimple"
                label={`${title()}を保存`}
                quiet
                disabled={props.saving || props.offline}
                onPress={props.onDownload}
              />
            </View>
          )}
        </View>
      }
    >
      <If when={saved()}>
        <MenuItem label="保存済みの本文を削除" icon="trash" destructive onSelect={props.onRemove} />
      </If>
      <If when={!saved()}>
        <MenuItem label="保存" icon="downloadSimple" onSelect={props.onDownload} />
      </If>
      <MenuItem label="読む" icon="bookOpen" onSelect={props.onRead} />
    </HoldMenu>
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
    duration: duration.instant,
  });

  const refresh = computed(async () => {
    const work = { source: props.source, workId: props.workId };
    if (untracked(offline)) return null;
    try {
      await refreshWork(work);
      return null;
    } catch (e) {
      return data.toAppError(e, "最新の作品情報を読み込めませんでした");
    }
  });
  /** The reader covers this page: what changes meanwhile is shown once, on the way back. */
  const covered = computed(() => nav.routes().at(-1)?.name === "reader");
  /** Again on the way back: an episode ahead may have been saved after the reader told of it. */
  const known = computed(async () => {
    if (!covered()) await knowWork(props);
  });
  let shown: data.Work | undefined;
  const detail = computed(() => {
    if (!covered() || !shown) shown = workOf(props);
    return shown;
  });

  const loadMoreEpisodes = async () => {
    if (untracked(offline)) return;
    try {
      await moreContents(props);
    } catch (e) {
      await showError(data.toAppError(e, "目次の続きを読み込めませんでした"));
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
        await contentsUpTo(props, episode);
      } catch (e) {
        await showError(data.toAppError(e, "目次の続きを読み込めませんでした"));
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

  const saveAll = async () => {
    const work = novel();
    if (!work) return;
    if (untracked(offline)) {
      toast("オフラインモード中は保存できません", "error");
      return;
    }
    try {
      if (!(await saveWork(props))) return;
      const short = savingOf(props)?.error;
      if (short) await showError({ title: "保存できなかった話があります", message: short });
      if (!workOf(props)?.inLibrary) {
        const add = await confirmAction({
          title: "ライブラリに追加しますか？",
          description: `「${work.title ?? work.workId}」をライブラリに追加しておくと、すぐに開けます。`,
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
  const saveOne = async (episode: number) => {
    if (untracked(offline)) {
      toast("オフラインモード中は保存できません", "error");
      return;
    }
    savingOnes.update((old) => new Set([...old, episode]));
    try {
      await saveEpisode(props, episode);
    } catch (e) {
      await showError(data.toAppError(e, "この話を保存できませんでした"));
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
      await forgetEpisode(props, episode);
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
  const progress = () => savingOf(props);
  const saving = () => progress() !== undefined && !progress()?.error;
  const refreshPending = () => refresh() === undefined && refresh.loading();
  const refreshError = () => refresh() ?? null;
  const detailError = () =>
    known.error() ? data.toAppError(known.error(), "作品情報を読み込めませんでした") : null;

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
          <Notice text="この作品は非公開になったか、削除されています。保存済みの情報を表示しています。" />
        ) : null}
        {refreshError() ? (
          <Notice
            text={
              novel() !== null
                ? "最新の作品情報を読み込めませんでした。保存済みの情報を表示しています。"
                : (refreshError()?.message ?? "")
            }
            onRetry={() => refresh.refetch()}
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
          style={styles.read}
          onPress={readOn}
        />
        <View style={styles.actions}>
          {/* The one of more use is at the right, as in a dialog. */}
          <BarAction
            label={saving() ? "保存を停止" : "すべて保存"}
            icon={saving() ? "x" : "downloadSimple"}
            disabled={offline() && !saving()}
            onPress={() => {
              if (saving()) {
                stopSaving(props);
                toast("保存を停止しました。保存済みの話は残ります。");
              } else {
                void saveAll();
              }
            }}
          />
          <BarAction
            label={d?.inLibrary === true ? "追加済み" : "ライブラリに追加"}
            icon={d?.inLibrary === true ? "heartFill" : "heart"}
            onPress={() => {
              void toggleLibrary();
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
                label="保存の進行状況"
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
                  {progress()?.error ?? ""}
                </Txt>
              ) : null}
            </View>
          ) : null}
          {n.story ? (
            <View style={styles.group}>
              <Txt lines={isShort() || storyExpanded() ? undefined : 5}>{n.story}</Txt>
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
  const headerRight = () => <IconButton icon="copy" label="作品情報をコピー" onPress={copyInfo} />;

  const ready = () => detailError() === null && novel() !== null;
  const initialLoading = () =>
    detailError() === null && !ready() && (known.loading() || refreshPending());

  return (
    <AppPage
      title={title()}
      // The page starts with its title; the bar repeats it once that is out of sight.
      headerTitle={
        <View
          accessibilityElementsHidden={scrolled() < 96}
          style={{
            opacity: scrolled() < 96 ? 0 : 1,
            transitionProperty: "opacity",
            transitionDuration: duration.fast,
          }}
        >
          <Txt kind="title" lines={1}>
            {title()}
          </Txt>
        </View>
      }
      headerRight={headerRight()}
      shared
    >
      <If when={detailError() !== null}>
        <EmptyState
          icon="warningCircle"
          title={detailError()?.title ?? "エラーが発生しました"}
          description={detailError()?.message ?? ""}
          action={<Button label="再試行" variant="secondary" onPress={() => known.refetch()} />}
        />
      </If>
      <If when={detailError() === null && !ready() && !initialLoading()}>
        <EmptyState
          icon="warningCircle"
          title={refreshError()?.title ?? "作品が見つかりませんでした"}
          description={
            refreshError()?.message ?? "作品が削除されたか、非公開になった可能性があります。"
          }
          action={
            refreshError() ? (
              <Button label="再試行" variant="secondary" onPress={() => refresh.refetch()} />
            ) : undefined
          }
        />
      </If>
      <If when={ready() || initialLoading()}>
        <List
          each={isShort() ? [] : episodes()}
          keyExtractor={(e: data.EpisodeMeta) => `${e.index}`}
          estimatedItemSize={64}
          separator={() => (
            <View style={{ opacity: rest.opacity }}>
              <Separator />
            </View>
          )}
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
                  <View
                    testID={titleKey(props, props.place)}
                    sharedBounds={titleKey(props, props.place)}
                  >
                    <Txt kind="headline" lines={5}>
                      {title()}
                    </Txt>
                  </View>
                  <View style={{ opacity: rest.opacity }}>{byline()}</View>
                </View>
              </View>
              <View style={{ opacity: rest.opacity }}>
                {notices()}
                {body()}
              </View>
              {initialLoading() ? <Loading /> : null}
              {ready() && !isShort() ? (
                <View style={[styles.contents, { opacity: rest.opacity }]}>
                  <SectionHeader title="目次" style={flex1} />
                  {unread() > 0 ? (
                    <Txt kind="small" tone="muted">
                      {`未読${unread()}話`}
                    </Txt>
                  ) : null}
                  {placeIsFar() ? (
                    <Button
                      label={arriving() ? "読み込み中…" : "続きの話へ"}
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
                  label={`第${missing()}話以降を表示`}
                  variant="secondary"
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
                  void saveOne(e().index);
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
