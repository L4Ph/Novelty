import { Clipboard, computed, List, safeAreaInsets, signal, Text, untracked, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { Button, IconButton } from "../ui/Button";
import { RowButton } from "../ui/RowButton";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { AppMenuItem, AppMenuSeparator, MenuPopup, MenuTriggerRow } from "../ui/Menu";
import { ProgressBar } from "../ui/ProgressBar";
import { Surface } from "../ui/Surface";
import { cardRow, color, control, flex1, radius, row, space, type } from "../ui/theme";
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
  removeNovelFromLibrary,
  settings,
  titleKey,
  toast,
  type Place,
} from "../store";

function EpisodeActions(props: {
  episode: data.EpisodeMeta;
  onDownload: () => void;
  onRemove: () => void;
  onRead: () => void;
}) {
  const open = signal(false);
  const close = () => open.set(false);
  return (
    <MenuTriggerRow>
      <MenuPopup
        open={open()}
        onOpenChange={open.set}
        trigger={
          <IconButton
            icon="more-horizontal"
            label="エピソードの操作"
            expanded={open()}
            hasPopup
            onPress={() => open.set(true)}
          />
        }
      >
        <If when={props.episode.isDownloaded === true}>
          <AppMenuItem
            label="ダウンロードを削除"
            icon="trash-2"
            destructive
            onSelect={() => {
              close();
              props.onRemove();
            }}
          />
        </If>
        <If when={props.episode.isDownloaded !== true}>
          <AppMenuItem
            label="ダウンロード"
            icon="download"
            onSelect={() => {
              close();
              props.onDownload();
            }}
          />
        </If>
        <AppMenuSeparator />
        <AppMenuItem
          label="読む"
          icon="book-open"
          onSelect={() => {
            close();
            props.onRead();
          }}
        />
      </MenuPopup>
    </MenuTriggerRow>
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
  /** The episode the user stopped at. */
  const isNext = (e: data.EpisodeMeta) => e.index === detail()?.lastReadEpisode;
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
            .join("・")}
        </Text>
      </View>
    );
  };

  const readLabel = () => {
    if (isShort()) return "読む";
    const last = detail()?.lastReadEpisode;
    return last ? `第${last}話から読む` : "第1話を読む";
  };

  const body = () => {
    const d = detail();
    const n = d?.novel;
    if (!n) return null;
    return (
      <View style={{ gap: space.lg }}>
        <Button
          label={readLabel()}
          icon="book-open"
          onPress={() => read(isShort() ? 1 : (d?.lastReadEpisode ?? 1), props.place)}
        />
        <View style={{ ...row, gap: space.sm }}>
          <Button
            label={d?.inLibrary === true ? "登録済み" : "登録する"}
            accessibilityLabel={d?.inLibrary === true ? "ライブラリ登録済み" : "ライブラリに追加"}
            variant="outline"
            icon="heart"
            style={flex1}
            onPress={() => {
              void toggleLibrary();
            }}
          />
          <Button
            label={saving() ? "保存を停止" : "すべて保存"}
            variant="outline"
            icon={saving() ? "x" : "download"}
            style={flex1}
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
        {n.keyword ? (
          <View style={{ ...row, flexWrap: "wrap", gap: space.sm }}>
            {n.keyword
              .split(" ")
              .filter((k) => k.length > 0)
              .map((k) => (
                <Text
                  style={{
                    ...type.caption,
                    borderRadius: radius.sm(),
                    backgroundColor: color.muted(),
                    paddingHorizontal: space.sm,
                    paddingVertical: space.xs,
                    color: color.mutedFg(),
                  }}
                >
                  {k}
                </Text>
              ))}
          </View>
        ) : null}
        {n.story ? (
          <View style={{ gap: space.xs }}>
            {!isShort() ? (
              <Text
                role="header"
                accessibilityLevel={2}
                style={{ ...type.callout, fontWeight: 600, color: color.fg() }}
              >
                あらすじ
              </Text>
            ) : null}
            <Text
              style={{
                ...type.body,
                lineHeight: 26,
                color: color.fg(),
                numberOfLines: isShort() || storyExpanded() ? undefined : 5,
              }}
            >
              {n.story}
            </Text>
            {!isShort() ? (
              <View style={{ alignItems: "flex-end" }}>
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
      </View>
    );
  };

  /** Made anew for each header that shows it: one element is in one place only. */
  const headerRight = () => (
    <IconButton icon="copy" label="作品情報をコピー" onPress={copyInfo} />
  );

  const ready = () => detailError() === null && Boolean(detail()?.novel);
  const initialLoading = () =>
    detailError() === null && !ready() && (detail.loading() || refreshPending());

  return (
    <AppPage title={title()} headerRight={headerRight()} shared>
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
          header={
            <View>
              <View style={{ gap: space.lg, padding: space.lg }}>
                {notices()}
                <View style={{ gap: space.sm }}>
                  {/* There from the first frame, before the page has loaded: the title lands here. */}
                  <Text
                    testID={titleKey(props, props.place)}
                    sharedBounds={titleKey(props, props.place)}
                    style={{ ...type.headline, color: color.fg(), numberOfLines: 3 }}
                  >
                    {title()}
                  </Text>
                  {byline()}
                </View>
                {body()}
              </View>
              {initialLoading() ? <Loading /> : null}
              {ready() && !isShort() ? (
                <Text
                  role="header"
                  accessibilityLevel={2}
                  style={{
                    ...type.callout,
                    fontWeight: 600,
                    color: color.fg(),
                    paddingHorizontal: space.lg,
                    paddingBottom: space.md,
                  }}
                >
                  目次
                </Text>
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
          {(e: () => data.EpisodeMeta, i: () => number) => (
            <View
              testID={episodeKey(props, e().index)}
              sharedBounds={episodeKey(props, e().index)}
              style={{
                ...row,
                ...cardRow(i() === 0, i() === episodes().length - 1),
                ...(isNext(e()) ? { backgroundColor: color.muted() } : {}),
              }}
            >
              <RowButton
                onPress={() => read(e().index)}
                accessibilityLabel={`${data.episodeTitle(e().index, e().subtitle)}${isNext(e()) ? "、続き" : ""}${e().isDownloaded === true ? "、保存済み" : ""}`}
                style={{
                  ...flex1,
                  ...row,
                  gap: space.md,
                  minHeight: 56,
                  paddingLeft: space.lg,
                  paddingVertical: space.sm,
                }}
              >
                <>
                  <Text style={{ ...type.footnote, minWidth: 28, color: color.mutedFg() }}>
                    {e().index}
                  </Text>
                  <View style={{ ...flex1, gap: 2 }}>
                    <Text
                      style={{
                        ...(isNext(e()) ? type.bodyStrong : type.body),
                        color: color.fg(),
                        numberOfLines: 2,
                      }}
                    >
                      {e().subtitle ?? "タイトルなし"}
                    </Text>
                    {e().update || e().isDownloaded === true ? (
                      <Text style={{ ...type.caption, color: color.mutedFg() }}>
                        {[e().update, e().isDownloaded === true ? "保存済み" : ""]
                          .filter((part) => part)
                          .join("・")}
                      </Text>
                    ) : null}
                  </View>
                  {isNext(e()) ? (
                    <Text style={{ ...type.footnote, fontWeight: 600, color: color.primary() }}>
                      続き
                    </Text>
                  ) : null}
                </>
              </RowButton>
              <EpisodeActions
                episode={e()}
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
