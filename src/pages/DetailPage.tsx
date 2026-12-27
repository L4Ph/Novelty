import { AlertDialog,  Menu,  MenuItem,  MenuSeparator } from "nsh/base";
import { Clipboard, computed, effect, signal, Text, View , List } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { menuItemStyle, popupStyle } from "../ui/popup";
import { ProgressBar } from "../ui/ProgressBar";
import { alpha, color, divider, dividerTop, flex1, focusRing, radius, row, rowPress } from "../ui/theme";
import {
  addNovelToLibrary,
  deleteEpisodeBody,
  downloadEpisode,
  downloadNovel,
  downloadState,
  downloadsRevision,
  invalidateLibrary,
  invalidateDownloads,
  libraryRevision,
  nav,
  removeNovelFromLibrary,
  settings,
  toast,
} from "../store";

function EpisodeActions(props: {
  episode: data.EpisodeMeta;
  onDownload: () => void;
  onRemove: () => void;
  onRead: () => void;
}) {
  const open = signal(false);
  return (
    <View style={{ paddingRight: 8 }}>
      <Menu
        open={open()}
        onOpenChange={({ open: next }) => open.set(next)}
        popupStyle={popupStyle()}
        backdropStyle={{ backgroundColor: "rgba(0, 0, 0, 0.4)" }}
        trigger={
          <IconButton
            icon="more-horizontal"
            label="エピソードの操作"
            onPress={() => open.set(true)}
          />
        }
      >
        <If when={props.episode.isDownloaded === true}>
          <MenuItem
            style={menuItemStyle()}
            onSelect={() => {
              open.set(false);
              props.onRemove();
            }}
          >
            <Text style={{ fontSize: 14, color: color.destructive() }}>ダウンロードを削除</Text>
          </MenuItem>
        </If>
        <If when={props.episode.isDownloaded !== true}>
          <MenuItem
            style={menuItemStyle()}
            onSelect={() => {
              open.set(false);
              props.onDownload();
            }}
          >
            <Text style={{ fontSize: 14, color: color.fg() }}>ダウンロード</Text>
          </MenuItem>
        </If>
        <MenuSeparator
          style={{ marginVertical: 4, height: 1, backgroundColor: color.border() }}
        />
        <MenuItem
          style={menuItemStyle()}
          onSelect={() => {
            open.set(false);
            props.onRead();
          }}
        >
          <Text style={{ fontSize: 14, color: color.fg() }}>読む</Text>
        </MenuItem>
      </Menu>
    </View>
  );
}

export function DetailPage(props: { source: data.Source; workId: string }) {
  const refreshToken = signal(0);
  const loading = signal(false);
  const error = signal<string | null>(null);
  const storyExpanded = signal(false);
  const pageCount = signal(1);

  const detail = computed(async () => {
    libraryRevision();
    downloadsRevision();
    refreshToken();
    return await data.novelDetail(props.source, props.workId);
  });

  const refresh = async () => {
    const s = settings();
    if (s.isOfflineMode) return;
    loading.set(true);
    error.set(null);
    try {
      const info = await data.fetchNovelInfo(props.source, props.workId);
      await data.saveNovelInfo(info);
      const toc = await data.fetchTocPage(props.source, props.workId, 1, info);
      if (toc.length) await data.saveToc(props.source, props.workId, toc);
      invalidateLibrary();
    } catch (e) {
      if (e instanceof data.NotFoundError) {
        await data.markPrivate(props.source, props.workId);
        invalidateLibrary();
      } else {
        error.set(String(e));
        const cached = await data.novelDetail(props.source, props.workId);
        if (cached.novel) toast("最新の作品情報を取得できませんでした。キャッシュを表示しています。");
      }
    } finally {
      loading.set(false);
    }
  };

  effect(() => {
    props.source;
    props.workId;
    void Promise.resolve().then(refresh);
  });

  const loadMoreEpisodes = async () => {
    const s = settings();
    const d = detail();
    const total = d?.novel?.generalAllNo ?? 0;
    if (s.isOfflineMode || !d || d.episodes.length >= total) return;
    const next = pageCount() + 1;
    pageCount.set(next);
    try {
      const episodes = await data.fetchTocPage(props.source, props.workId, next, d.novel);
      if (episodes.length) await data.saveToc(props.source, props.workId, episodes);
      invalidateDownloads();
    } catch (e) {
      toast(`ページ ${next} の更新に失敗しました: ${e}`);
    }
  };

  const toggleLibrary = async () => {
    const d = detail();
    if (!d?.novel) return;
    if (!d.inLibrary) {
      try {
        await addNovelToLibrary(d.novel);
      } catch (e) {
        toast(`ライブラリに追加できませんでした: ${e}`);
      }
      return;
    }
    const result = await AlertDialog.show({
      title: "ライブラリから削除",
      description: `「${d.novel.title ?? "タイトルなし"}」をライブラリから削除しますか？`,
      presentation: "actionSheet",
      actions: [
        { label: "キャンセル", role: "cancel", id: "cancel" },
        { label: "ライブラリから削除", id: "remove" },
        { label: "ダウンロードも削除", role: "destructive", id: "delete" },
      ],
    });
    if (result.action !== "remove" && result.action !== "delete") return;
    try {
      await removeNovelFromLibrary(props.source, props.workId, result.action === "delete");
      toast("ライブラリから削除しました");
    } catch (e) {
      toast(`ライブラリから削除できませんでした: ${e}`);
    }
  };

  const downloadAll = async () => {
    const d = detail();
    if (!d?.novel) return;
    if (settings().isOfflineMode) {
      toast("オフラインモード中はエピソードのダウンロード・削除ができません");
      return;
    }
    try {
      const result = await downloadNovel(d.novel, d.episodes);
      invalidateDownloads();
      if (result.failures > 0) toast(`${result.failures}話のダウンロードに失敗しました`);
      if (result.needsLibraryAddition) {
        const choice = await AlertDialog.show({
          title: "ライブラリに追加しますか?",
          description: `「${d.novel.title ?? d.novel.workId}」をライブラリに追加します。`,
          actions: [
            { label: "キャンセル", role: "cancel", id: "cancel" },
            { label: "追加", id: "add" },
          ],
        });
        if (choice.action === "add") await addNovelToLibrary(d.novel);
      }
    } catch (e) {
      toast(`ダウンロードに失敗しました: ${e}`);
    }
  };

  const downloadOne = async (ep: data.EpisodeMeta) => {
    if (settings().isOfflineMode) {
      toast("オフラインモード中はエピソードのダウンロード・削除ができません");
      return;
    }
    try {
      const ok = await downloadEpisode(props.source, props.workId, ep, detail()?.novel ?? null);
      if (!ok) toast("ダウンロードに失敗しました");
    } catch (e) {
      toast(`ダウンロードに失敗しました: ${e}`);
    }
  };

  const removeOne = async (ep: data.EpisodeMeta) => {
    if (settings().isOfflineMode) {
      toast("オフラインモード中はエピソードのダウンロード・削除ができません");
      return;
    }
    try {
      await deleteEpisodeBody(props.source, props.workId, ep.index);
    } catch (e) {
      toast(`削除に失敗しました: ${e}`);
    }
  };

  const copyInfo = () => {
    const n = detail()?.novel;
    if (!n) return;
    const url = data.buildWorkUrl(n.source, n.workId);
    Clipboard.writeText(`${n.title ?? ""}\n${url}`)
      .then(() => toast("コピーしました"))
      .catch((e) => toast(`コピーに失敗しました: ${e}`));
  };

  const title = () => detail()?.novel?.title ?? props.workId;
  const isShort = () => detail()?.novel?.novelType === 2;
  const totalEpisodes = () => detail()?.novel?.generalAllNo ?? 0;
  const episodes = () => detail()?.episodes ?? [];
  const visibleEpisodes = () => episodes().slice(0, pageCount() * 100);
  const hasMoreEpisodes = () =>
    !isShort() && visibleEpisodes().length < totalEpisodes() && episodes().length < totalEpisodes();
  const progress = () => downloadState(props.source, props.workId);
  const offline = () => settings().isOfflineMode;

  const novelHeader = () => {
    const d = detail();
    const n = d?.novel;
    if (!n) return <View />;
    return (
      <View style={{ gap: 16, paddingHorizontal: 16, paddingBottom: 16, paddingTop: 20 }}>
        {n.isPrivate === true ? (
          <View
            style={{
              borderRadius: radius.md(),
              backgroundColor: alpha(color.destructive(), 0.15),
              padding: 12,
            }}
          >
            <Text style={{ fontSize: 14, color: color.destructive() }}>
              この作品は非公開・削除されているため、新しいデータを取得できません。キャッシュから表示しています。
            </Text>
          </View>
        ) : null}
        <View style={{ gap: 8 }}>
          <Text
            style={{ fontSize: 24, fontWeight: 700, color: color.fg(), numberOfLines: 3 }}
          >
            {n.title ?? props.workId}
          </Text>
          <View style={{ ...row, flexWrap: "wrap", gap: 8 }}>
            <Text
              style={{
                borderRadius: radius.sm(),
                backgroundColor: color.muted(),
                paddingHorizontal: 8,
                paddingVertical: 2,
                fontSize: 12,
                fontWeight: 600,
                color: color.mutedFg(),
              }}
            >
              {n.source === "narou" ? "なろう" : "カクヨム"}
            </Text>
            {data.metaText(n) ? (
              <Text style={{ fontSize: 12, color: color.mutedFg() }}>{data.metaText(n)}</Text>
            ) : null}
          </View>
          {n.userId !== null && n.userId !== undefined ? (
            <View style={{ alignItems: "flex-start" }}>
              <Button
                label={n.writer ?? "作者"}
                variant="ghost"
                size="sm"
                onPress={() => nav.push({ name: "author", userId: n.userId as number })}
              />
            </View>
          ) : (
            <Text style={{ fontSize: 16, color: color.mutedFg() }}>{n.writer ?? ""}</Text>
          )}
        </View>
        <Button
          label={d?.inLibrary === true ? "ライブラリ登録済み" : "ライブラリに追加"}
          variant={d?.inLibrary === true ? "outline" : "primary"}
          icon={d?.inLibrary === true ? "heart" : undefined}
          onPress={() => {
            void toggleLibrary();
          }}
        />
        {loading() ? (
          <Text style={{ fontSize: 14, color: color.mutedFg() }}>更新中…</Text>
        ) : null}
        {error() !== null ? (
          <Text style={{ fontSize: 12, color: color.destructive() }}>
            更新に失敗しました: {error()}
          </Text>
        ) : null}
        {progress() ? (
          <View style={{ gap: 6 }}>
            <ProgressBar
              value={progress()!.total > 0 ? (progress()!.current / progress()!.total) * 100 : 0}
              label="ダウンロード進捗"
            />
            <Text style={{ fontSize: 12, color: color.mutedFg() }}>
              {`${progress()!.current} / ${progress()!.total} 話`}
            </Text>
            {progress()!.error ? (
              <Text style={{ fontSize: 12, color: color.destructive() }}>{progress()!.error}</Text>
            ) : null}
          </View>
        ) : null}
        <View style={{ ...row, flexWrap: "wrap", gap: 8 }}>
          <Button
            label="一括ダウンロード"
            variant="outline"
            size="sm"
            icon="download"
            disabled={offline()}
            onPress={() => {
              void downloadAll();
            }}
          />
          {offline() ? (
            <Text style={{ fontSize: 12, color: color.mutedFg() }}>
              オフラインモード中はダウンロードできません
            </Text>
          ) : null}
        </View>
        {n.keyword ? (
          <View style={{ ...row, flexWrap: "wrap", gap: 6 }}>
            {n.keyword
              .split(" ")
              .filter((k) => k.length > 0)
              .map((k) => (
                <Text
                  style={{
                    borderRadius: radius.sm(),
                    backgroundColor: color.muted(),
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    fontSize: 12,
                    color: color.mutedFg(),
                  }}
                >
                  {k}
                </Text>
              ))}
          </View>
        ) : null}
        {n.story ? (
          <View style={{ gap: 4 }}>
            {!isShort() ? (
              <Text role="header" style={{ fontSize: 16, fontWeight: 600, color: color.fg() }}>
                あらすじ
              </Text>
            ) : null}
            <Text
              style={{
                fontSize: 16,
                lineHeight: 28,
                color: color.fg(),
                numberOfLines: isShort() || storyExpanded() ? undefined : 5,
              }}
            >
              {n.story}
            </Text>
            {!isShort() ? (
              <View style={{ alignItems: "flex-end" }}>
                <Button
                  label={storyExpanded() ? "閉じる" : "もっと読む"}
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

  const readButton = () => (
    <View style={[{ backgroundColor: color.bg(), padding: 12 }, dividerTop()]}>
      <Button
        label={
          isShort()
            ? "読む"
            : detail()?.lastReadEpisode
              ? `第${detail()?.lastReadEpisode}話から読む`
              : "第1話を読む"
        }
        icon="book-open"
        onPress={() =>
          nav.push({
            name: "reader",
            source: props.source,
            workId: props.workId,
            episode: isShort() ? 1 : (detail()?.lastReadEpisode ?? 1),
          })
        }
      />
    </View>
  );

  const headerRight = <IconButton icon="copy" label="作品情報をコピー" onPress={copyInfo} />;

  const ready = () => detail() !== undefined && !detail.error() && detail()?.novel !== null && detail()?.novel !== undefined;

  return (
    <AppPage title={title()} headerRight={headerRight}>
      <If when={detail() === undefined && detail.loading()}>
        <View style={{ ...flex1, justifyContent: "center" }}>
          <Loading />
        </View>
      </If>
      <If when={detail.error()}>
        <EmptyState
          icon="circle-alert"
          title="作品情報を読み込めませんでした"
          description={String(detail.error() ?? "")}
        />
      </If>
      <If when={detail() !== undefined && !detail.error() && !detail()?.novel}>
        <EmptyState icon="circle-alert" title="作品が見つかりませんでした" />
      </If>
      <If when={ready() && isShort()}>
        <View style={flex1}>
          <View style={{ ...flex1, overflow: "hidden" }}>{novelHeader()}</View>
          {readButton()}
        </View>
      </If>
      <If when={ready() && !isShort()}>
        <View style={flex1}>
          <List
            each={visibleEpisodes()}
            keyExtractor={(e: data.EpisodeMeta) => `${e.index}`}
            estimatedItemSize={72}
            style={{ flex: 1 }}
            header={
              <View>
                {novelHeader()}
                <View
                  style={[
                    { paddingHorizontal: 16, paddingBottom: 4, paddingTop: 16 },
                    dividerTop(),
                  ]}
                >
                  <Text role="header" style={{ fontSize: 16, fontWeight: 600, color: color.fg() }}>
                    {`全${totalEpisodes()}話`}
                  </Text>
                </View>
              </View>
            }
            footer={
              hasMoreEpisodes() ? (
                <View style={{ alignItems: "center", padding: 16 }}>
                  <Button
                    label="もっと見る"
                    variant="outline"
                    size="sm"
                    onPress={() => {
                      void loadMoreEpisodes();
                    }}
                  />
                </View>
              ) : null
            }
          >
            {(e: () => data.EpisodeMeta) => (
              <View style={[{ ...row, backgroundColor: color.bg() }, divider()]}>
                <View
                  role="button"
                  onPress={() =>
                    nav.push({
                      name: "reader",
                      source: props.source,
                      workId: props.workId,
                      episode: e().index,
                    })
                  }
                  style={{ ...flex1, gap: 2, paddingHorizontal: 16, paddingVertical: 12 }}
                  activeStyle={rowPress()}
                  hoverStyle={rowPress()}
                  focusVisibleStyle={focusRing()}
                >
                  <Text style={{ fontSize: 12, fontWeight: 600, color: color.primary() }}>
                    {`第${e().index}話`}
                  </Text>
                  <Text style={{ fontSize: 16, color: color.fg(), numberOfLines: 2 }}>
                    {e().subtitle ?? "No Title"}
                  </Text>
                  {e().update ? (
                    <Text style={{ fontSize: 12, color: color.mutedFg() }}>
                      {`更新日: ${e().update}`}
                    </Text>
                  ) : null}
                </View>
                {e().isDownloaded === true ? (
                  <View style={{ paddingLeft: 4 }}>
                    <Text style={{ fontSize: 12, color: color.primary() }}>保存済</Text>
                  </View>
                ) : null}
                <EpisodeActions
                  episode={e()}
                  onDownload={() => {
                    void downloadOne(e());
                  }}
                  onRemove={() => {
                    void removeOne(e());
                  }}
                  onRead={() =>
                    nav.push({
                      name: "reader",
                      source: props.source,
                      workId: props.workId,
                      episode: e().index,
                    })
                  }
                />
              </View>
            )}
          </List>
          {readButton()}
        </View>
      </If>
    </AppPage>
  );
}
