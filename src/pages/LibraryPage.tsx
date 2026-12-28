import { computed, List, signal, Text, View } from "nsh";
import { Disclosure } from "../ui/Disclosure";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { TabHeader } from "../components/PageHeader";
import { Button, IconButton } from "../ui/Button";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { AppMenuItem, AppMenuSeparator, MenuPopup, MenuTriggerRow } from "../ui/Menu";
import { ProgressBar } from "../ui/ProgressBar";
import { RowButton } from "../ui/RowButton";
import { Segmented } from "../ui/Segmented";
import { SelectField } from "../ui/SelectField";
import { SwitchRow } from "../ui/SwitchRow";
import { color, finish, row, screen, space, touchTarget, type } from "../ui/theme";
import {
  historyRevision,
  libraryRevision,
  nav,
  openWork,
  removeNovelFromLibrary,
  resumeWork,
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

function NovelActions(props: { novel: data.Novel }) {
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
            label="その他の操作"
            expanded={open()}
            hasPopup
            onPress={() => open.set(true)}
          />
        }
      >
        <AppMenuItem
          label="ライブラリから削除"
          onSelect={() => {
            close();
            void confirmRemove(props.novel, false);
          }}
        />
        <AppMenuSeparator />
        <AppMenuItem
          label="ダウンロードも削除"
          destructive
          onSelect={() => {
            close();
            void confirmRemove(props.novel, true);
          }}
        />
      </MenuPopup>
    </MenuTriggerRow>
  );
}

/** The work the user stopped in the middle of, one press from its text. */
function Resume(props: { novel: data.Novel }) {
  const at = () => props.novel.lastEpisodeId ?? 0;
  const total = () => Math.max(at(), props.novel.generalAllNo ?? 0);
  return (
    <View
      style={{
        ...finish.card(),
        marginHorizontal: space.lg,
        marginBottom: space.lg,
        padding: space.lg,
        gap: space.sm,
      }}
    >
      <RowButton
        onPress={() => openWork(props.novel, "resume")}
        style={{ minHeight: touchTarget, justifyContent: "center" }}
      >
        <Text
          testID={titleKey(props.novel, "resume")}
          sharedBounds={titleKey(props.novel, "resume")}
          style={{ ...type.title, color: color.fg(), numberOfLines: 2 }}
        >
          {props.novel.title ?? "タイトルなし"}
        </Text>
      </RowButton>
      <ProgressBar value={(at() / total()) * 100} label="読んだところ" />
      <Text style={{ ...type.footnote, color: color.mutedFg() }}>
        {`第${at()}話まで・全${total()}話`}
      </Text>
      <Button label="続きを読む" onPress={() => resumeWork(props.novel, "resume")} />
    </View>
  );
}

export function LibraryPage(props: { onOpenExplore?: () => void }) {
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
  const reading = () =>
    view()
      .all.filter((n) => n.lastEpisodeId)
      .sort((a, b) => (b.viewedAt ?? 0) - (a.viewedAt ?? 0))
      .slice(0, 1);
  const error = () =>
    result.error() ? data.toAppError(result.error(), "ライブラリを読み込めませんでした") : null;

  return (
    <View style={screen()}>
      <TabHeader title="ライブラリ">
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
      </TabHeader>
      <List
        each={view().filtered}
        keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
        estimatedItemSize={92}
        style={{ flex: 1 }}
        contentStyle={{ paddingBottom: space.lg }}
        header={
          <View style={{ paddingBottom: space.lg }}>
            {reading().map((novel) => (
              <Resume novel={novel} />
            ))}
            <View style={{ paddingHorizontal: space.lg }}>
              <Segmented
                label="サイトで絞り込み"
                value={sourceFilter()}
                onChange={setSource}
                options={[
                  { value: "", label: "すべて" },
                  { value: "narou", label: "なろう" },
                  { value: "kakuyomu", label: "カクヨム" },
                ]}
              />
            </View>
            <Disclosure
              open={filterOpen()}
              content={
                <View
                  style={{
                    ...finish.card(),
                    gap: space.md,
                    marginHorizontal: space.lg,
                    marginTop: space.md,
                    paddingTop: space.xs,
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
        {(n: () => data.Novel, i: () => number) => (
          <NovelTile
            novel={n()}
            place="library"
            first={i() === 0}
            last={i() === view().filtered.length - 1}
            action={<NovelActions novel={n()} />}
          />
        )}
      </List>
    </View>
  );
}
