import { computed, List, signal, View } from "nsh";
import { Disclosure } from "../ui/Disclosure";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { Button, IconButton } from "../ui/Button";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { AppMenuItem, AppMenuSeparator, MenuPopup, MenuTriggerRow } from "../ui/Menu";
import { Segmented } from "../ui/Segmented";
import { SelectField } from "../ui/SelectField";
import { SwitchRow } from "../ui/SwitchRow";
import { color, divider, flex1, row, screen, space } from "../ui/theme";
import { libraryRevision, nav, removeNovelFromLibrary, toast } from "../store";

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

export function LibraryPage(props: { onOpenExplore?: () => void }) {
  const sourceFilter = signal("");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);

  const result = computed(async () => {
    libraryRevision();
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
  const error = () =>
    result.error() ? data.toAppError(result.error(), "ライブラリを読み込めませんでした") : null;

  return (
    <View style={screen()}>
      <View
        style={[
          { ...row, gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
          divider(),
        ]}
      >
        <View style={flex1}>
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
      </View>
      <Disclosure
        open={filterOpen()}
        content={
          <View
            style={{
              gap: space.sm,
              paddingBottom: space.md,
              backgroundColor: color.card(),
              ...divider(),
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
                variant="outline"
                size="sm"
                onPress={() => {
                  onlyOngoing.set(false);
                  genreId.set("");
                }}
              />
              <Button label="閉じる" size="sm" onPress={() => filterOpen.set(false)} />
            </View>
          </View>
        }
      >
        <View />
      </Disclosure>
      <If when={result() === undefined && result.loading()}>
        <View style={{ ...flex1, justifyContent: "center" }}>
          <Loading />
        </View>
      </If>
      <If when={error() !== null}>
        <EmptyState
          icon="circle-alert"
          title={error()?.title ?? "エラーが発生しました"}
          description={error()?.message ?? ""}
          action={<Button label="再試行" variant="outline" onPress={() => result.refetch()} />}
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
      <If when={view().filtered.length > 0}>
        <List
          each={view().filtered}
          keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
          estimatedItemSize={86}
          style={{ flex: 1 }}
        >
          {(n: () => data.Novel) => (
            <NovelTile
              novel={n()}
              onPress={() =>
                nav.push({
                  name: "detail",
                  source: n().source,
                  workId: n().workId,
                  title: n().title ?? "",
                })
              }
              action={<NovelActions novel={n()} />}
            />
          )}
        </List>
      </If>
    </View>
  );
}
