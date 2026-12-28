import { Clipboard, computed, List, safeAreaInsets, signal, Text, untracked, View } from "nsh";
import { ContextMenu } from "nsh/base";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { ReadButton } from "../components/ReadButton";
import { Button, IconButton } from "../ui/Button";
import { RowButton } from "../ui/RowButton";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Icon, type IconName } from "../ui/Icon";
import { Loading } from "../ui/Loading";
import { AppMenuItem, AppMenuSeparator } from "../ui/Menu";
import { ProgressBar } from "../ui/ProgressBar";
import { Surface } from "../ui/Surface";
import {
  color,
  control,
  divider,
  flex1,
  motion,
  popupSurface,
  prose,
  row,
  space,
  type,
} from "../ui/theme";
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

/** An episode whose menu a held finger opens. */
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
    <ContextMenu
      popupStyle={popupSurface()}
      backdropStyle={{ backgroundColor: color.overlay() }}
      trigger={
        <View
          testID={props.sharedKey}
          sharedBounds={props.sharedKey}
          style={{ ...divider(), backgroundColor: color.bg() }}
        >
          <RowButton
            onPress={props.onRead}
            accessibilityLabel={`${data.episodeTitle(props.episode.index, props.episode.subtitle)}${props.next ? "、続き" : ""}${saved() ? "、保存済み" : ""}`}
            style={{
              ...row,
              alignItems: "baseline",
              gap: space.md,
              paddingHorizontal: space.page,
              paddingVertical: space.md,
            }}
          >
            <>
              <Text
                style={{
                  ...type.name,
                  ...flex1,
                  color: props.passed ? color.mutedFg() : color.fg(),
                  numberOfLines: 2,
                }}
              >
                {data.episodeTitle(props.episode.index, props.episode.subtitle)}
              </Text>
              {props.next ? (
                <Text style={{ ...type.footnote, fontWeight: 600, color: color.primary() }}>
                  続き
                </Text>
              ) : null}
              {saved() ? (
                <Text style={{ ...type.caption, color: color.mutedFg() }}>保存済み</Text>
              ) : null}
            </>
          </RowButton>
        </View>
      }
    >
      <If when={saved()}>
        <AppMenuItem
          label="ダウンロードを削除"
          icon="trash-2"
          destructive
          onSelect={props.onRemove}
        />
      </If>
      <If when={!saved()}>
        <AppMenuItem label="ダウンロード" icon="download" onSelect={props.onDownload} />
      </If>
      <AppMenuSeparator />
      <AppMenuItem label="読む" icon="book-open" onSelect={props.onRead} />
    </ContextMenu>
  );
}

/** One of the two things to do with a work beside reading it. */
function WorkAction(props: {
  label: string;
  accessibilityLabel?: string;
  icon: IconName;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <RowButton
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      style={{ ...row, ...flex1, justifyContent: "center", gap: space.sm, minHeight: 56 }}
    >
      <>
        <Icon name={props.icon} size="sm" tone={props.on === true ? "primary" : "default"} />
        <Text
          style={{
            ...type.footnote,
            fontWeight: 600,
            color: props.on === true ? color.primary() : color.fg(),
          }}
        >
          {props.label}
        </Text>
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

  const refresh = computed(async () => {
    const src = props.source;
    const wid = props.workId;
    const offline = untracked(() => settings().isOfflineMode);
    if (offline) return null;
    try {
      const info = await data.fetchNovelInfo(src, wid);
      await data.saveNovelInfo(info);
      const toc = await data.fetchTocPage(src, wid, 1, info);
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
    if (!d?.novel) return;
    if (!d.inLibrary) {
      try {
        await addNovelToLibrary(d.novel);
        toast("ライブラリに追加しました");
      } catch (e) {
        await showError(data.toAppError(e, "ライブラリに追加できませんでした"));
      }
      return;
    }
    const ok = await confirmAction({
      title: "ライブラリから削除",
      description: `「${d.novel.title ?? "タイトルなし"}」をライブラリから削除しますか？ダウンロード済みの本文は残ります。`,
      confirmLabel: "ライブラリから削除",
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
    const d = detail();
    if (!d?.novel) return;
    if (untracked(() => settings().isOfflineMode)) {
      toast("オフラインモード中はダウンロードできません", "error");
      return;
    }
    try {
      const result = await downloadNovel(d.novel, d.episodes);
      invalidateDownloads();
      if (result.failures > 0) {
        await showError({
          title: "一部の話をダウンロードできませんでした",
          message: `${result.failures}話のダウンロードに失敗しました。`,
        });
      }
      if (result.needsLibraryAddition) {
        const add = await confirmAction({
          title: "ライブラリに追加しますか?",
          description: `「${d.novel.title ?? d.novel.workId}」をライブラリに追加します。`,
          confirmLabel: "追加",
        });
        if (add) await addNovelToLibrary(d.novel);
      }
    } catch (e) {
      await showError(data.toAppError(e, "ダウンロードに失敗しました"));
    }
  };

  const downloadOne = async (ep: data.EpisodeMeta) => {
    if (untracked(() => settings().isOfflineMode)) {
      toast("オフラインモード中はダウンロードできません", "error");
      return;
    }
    try {
      const ok = await downloadEpisode(props.source, props.workId, ep, detail()?.novel ?? null);
      if (!ok) {
        await showError({
          title: "ダウンロードに失敗しました",
          message: "この話を保存できませんでした。",
        });
      }
    } catch (e) {
      await showError(data.toAppError(e, "ダウンロードに失敗しました"));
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
      await showError(data.toAppError(e, "削除に失敗しました"));
    }
  };

  const copyInfo = () => {
    const n = detail()?.novel;
    if (!n) return;
    const url = data.buildWorkUrl(n.source, n.workId);
    Clipboard.writeText(`${n.title ?? ""}\n${url}`)
      .then(() => toast("コピーしました"))
      .catch((e) => {
        void showError(data.toAppError(e, "コピーに失敗しました"));
      });
  };

  const title = () => detail()?.novel?.title ?? props.title;
  const isShort = () => detail()?.novel?.novelType === 2;
  const totalEpisodes = () => detail()?.novel?.generalAllNo ?? 0;
  const episodes = () => detail()?.episodes ?? [];
  const hasMoreEpisodes = () => !isShort() && episodes().length < totalEpisodes();
  /** Where the user stopped; unset when nothing is read. */
  const place = computed(() => {
    nav.routes(); // Coming back from the reader, the place is another.
    const last = detail()?.lastReadEpisode;
    return last ? nextPlace(props, last, totalEpisodes()) : null;
  });
  /** As the library counts it: 0 as well when nothing is read. */
  const unread = () => {
    const last = detail()?.lastReadEpisode;
    return last ? totalEpisodes() - last : 0;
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
      <View style={{ gap: space.lg }}>
        {isPrivate ? (
          <Surface tone="destructive-subtle" style={{ borderColor: color.destructive() }}>
            <Text style={{ ...type.footnote, color: color.destructive() }}>
              この作品は非公開・削除されているため、新しいデータを取得できません。保存済みの情報を表示しています。
            </Text>
          </Surface>
        ) : null}
        {refreshError() ? (
          <Surface tone="warning-subtle" style={{ gap: space.sm }}>
            <Text style={{ ...type.footnote, color: color.fg() }}>
              {refresh()?.hasCache === true
                ? "最新の作品情報を取得できませんでした。保存済みの情報を表示しています。"
                : (refresh()?.error.message ?? "")}
            </Text>
            <View style={{ ...row, justifyContent: "flex-end" }}>
              <Button label="再試行" variant="outline" onPress={() => refresh.refetch()} />
            </View>
          </Surface>
        ) : null}
      </View>
    );
  };

  const byline = () => {
    const n = detail()?.novel;
    if (!n) return null;
    return (
      <View style={{ gap: space.xs }}>
        {n.userId !== null && n.userId !== undefined ? (
          // The name starts where the title does; the room to press reaches past it.
          <View style={{ alignItems: "flex-start", marginLeft: -control.sm.paddingX }}>
            <Button
              label={n.writer ?? "作者"}
              variant="ghost"
              size="sm"
              onPress={() => nav.push({ name: "author", userId: n.userId as number })}
            />
          </View>
        ) : (
          <Text style={{ ...type.body, color: color.mutedFg() }}>{n.writer ?? ""}</Text>
        )}
        <Text style={{ ...type.footnote, color: color.mutedFg() }}>
          {[
            n.source === "narou" ? "なろう" : "カクヨム",
            data.statusLabel(n),
            isShort() ? "" : `全${totalEpisodes()}話`,
            data.metaText(n),
            refreshPending() ? "更新中…" : "",
          ]
            .filter((part) => part)
            .join("　")}
        </Text>
      </View>
    );
  };

  const readOn = () => read(isShort() ? 1 : (place()?.episode ?? 1), props.place);
  const from = () => (place() ? "続きから" : "はじめから");
  /** What a press on the dark face reads. */
  const nextTitle = () => {
    if (isShort()) return from();
    const index = place()?.episode ?? 1;
    return data.episodeTitle(index, episodes().find((e) => e.index === index)?.subtitle);
  };

  const body = () => {
    const d = detail();
    const n = d?.novel;
    if (!n) return null;
    return (
      <View>
        <View style={{ ...row, gap: space.lg, padding: space.page, backgroundColor: color.ink() }}>
          <View style={{ ...flex1, gap: space.xs }}>
            <Text style={{ ...type.footnote, color: color.inkMuted() }}>
              {isShort() ? "短編" : from()}
            </Text>
            <Text style={{ ...type.name, color: color.onInk(), numberOfLines: 2 }}>
              {nextTitle()}
            </Text>
          </View>
          <ReadButton label={`${nextTitle()}${isShort() ? "" : "を"}読む`} onPress={readOn} />
        </View>
        <View style={{ ...row, ...divider() }}>
          <WorkAction
            label={d?.inLibrary === true ? "ライブラリにあり" : "ライブラリに追加"}
            accessibilityLabel={d?.inLibrary === true ? "ライブラリ登録済み" : "ライブラリに追加"}
            icon="heart"
            on={d?.inLibrary === true}
            onPress={() => {
              void toggleLibrary();
            }}
          />
          <View style={{ width: 1, height: space.xl, backgroundColor: color.border() }} />
          <WorkAction
            label={saving() ? "保存を停止" : "すべて保存"}
            icon={saving() ? "x" : "download"}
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
        <View style={{ gap: space.xl, padding: space.page, paddingTop: space.xl }}>
          {offline() ? (
            <Text style={{ ...type.footnote, color: color.mutedFg() }}>
              オフラインモード中はダウンロードできません
            </Text>
          ) : null}
          {progress() ? (
            <View style={{ gap: space.xs }}>
              <ProgressBar
                value={
                  (progress()?.total ?? 0) > 0
                    ? ((progress()?.current ?? 0) / (progress()?.total ?? 1)) * 100
                    : 0
                }
                label="ダウンロード進捗"
              />
              <Text style={{ ...type.caption, color: color.mutedFg() }}>
                {`${progress()?.current ?? 0} / ${progress()?.total ?? 0} 話`}
              </Text>
              {progress()?.error ? (
                <Text
                  role="alert"
                  accessibilityLiveRegion="assertive"
                  style={{ ...type.caption, color: color.destructive() }}
                >
                  {progress()?.error}
                </Text>
              ) : null}
            </View>
          ) : null}
          {n.story ? (
            <View style={{ gap: space.xs }}>
              <Text
                style={{
                  ...prose,
                  color: color.fg(),
                  numberOfLines: isShort() || storyExpanded() ? undefined : 5,
                }}
              >
                {n.story}
              </Text>
              {!isShort() ? (
                <View style={{ alignItems: "flex-start", marginLeft: -control.sm.paddingX }}>
                  <Button
                    label={storyExpanded() ? "閉じる" : "すべて表示"}
                    variant="ghost"
                    size="sm"
                    onPress={() => storyExpanded.set(!storyExpanded())}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          {n.keyword ? (
            <Text style={{ ...type.footnote, lineHeight: 22, color: color.mutedFg() }}>
              {n.keyword
                .split(" ")
                .filter((k) => k.length > 0)
                .join("　")}
            </Text>
          ) : null}
        </View>
      </View>
    );
  };

  /** Made anew for each header that shows it: one element is in one place only. */
  const headerRight = () => <IconButton icon="copy" label="作品情報をコピー" onPress={copyInfo} />;

  const ready = () => detailError() === null && Boolean(detail()?.novel);
  const initialLoading = () =>
    detailError() === null && !ready() && (detail.loading() || refreshPending());

  return (
    <AppPage
      title={title()}
      // The page starts with its title; the bar repeats it once that is out of sight.
      headerTitle={
        <Text
          accessibilityElementsHidden={scrolled() < 96}
          style={{
            ...type.name,
            color: color.fg(),
            numberOfLines: 1,
            opacity: scrolled() < 96 ? 0 : 1,
            transitionProperty: "opacity",
            transitionDuration: motion.fast,
          }}
        >
          {title()}
        </Text>
      }
      headerRight={headerRight()}
      shared
    >
      <If when={detailError() !== null}>
        <EmptyState
          icon="circle-alert"
          title={detailError()?.title ?? "エラーが発生しました"}
          description={detailError()?.message ?? ""}
          action={<Button label="再試行" variant="outline" onPress={() => detail.refetch()} />}
        />
      </If>
      <If when={detailError() === null && !ready() && !initialLoading()}>
        <EmptyState
          icon="circle-alert"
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
          style={{ flex: 1 }}
          contentStyle={{ paddingBottom: insets().bottom + space.xl }}
          onScroll={(e) => scrolled.set(e.offset.y)}
          header={
            <View>
              <View
                style={{
                  gap: space.lg,
                  paddingHorizontal: space.page,
                  paddingTop: space.sm,
                  paddingBottom: space.xl,
                }}
              >
                {notices()}
                <View style={{ gap: space.sm }}>
                  {/* There from the first frame, before the page has loaded: the title lands here. */}
                  <Text
                    testID={titleKey(props, props.place)}
                    sharedBounds={titleKey(props, props.place)}
                    style={{ ...type.headline, color: color.fg(), numberOfLines: 5 }}
                  >
                    {title()}
                  </Text>
                  {byline()}
                </View>
              </View>
              {body()}
              {initialLoading() ? <Loading /> : null}
              {ready() && !isShort() ? (
                <View
                  style={{
                    ...row,
                    ...divider(),
                    alignItems: "baseline",
                    paddingHorizontal: space.page,
                    paddingBottom: space.md,
                  }}
                >
                  <Text
                    role="header"
                    accessibilityLevel={2}
                    style={{ ...type.callout, ...flex1, fontWeight: 600, color: color.fg() }}
                  >
                    目次
                  </Text>
                  {unread() > 0 ? (
                    <Text style={{ ...type.caption, color: color.mutedFg() }}>
                      {`残り${unread()}話`}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          }
          footer={
            hasMoreEpisodes() ? (
              <View style={{ alignItems: "center", padding: space.lg }}>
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
          )}
        </List>
      </If>
    </AppPage>
  );
}

function untrackedOffline(): boolean {
  return untracked(() => settings().isOfflineMode);
}
