import { computed, List, signal, View } from "nsh";
import { Disclosure } from "../ui/Disclosure";
import * as data from "../data";
import { NovelTile, type Count } from "../components/NovelTile";
import { createSearch, SearchForm, SearchResults } from "../components/Search";
import { SiteTabs } from "../components/SiteTabs";
import { Button, IconButton } from "../ui/Button";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { AppMenuItem, AppMenuSeparator, HoldMenu } from "../ui/Menu";
import { SelectField } from "../ui/SelectField";
import { SwitchRow } from "../ui/SwitchRow";
import { divider, row, screen, space } from "../ui/theme";
import { historyRevision, libraryRevision, removeNovelFromLibrary, toast } from "../store";

async function confirmRemove(novel: data.Novel, deleteDownloads: boolean) {
  const title = novel.title ?? novel.workId;
  const ok = await confirmAction({
    title: "ライブラリから削除",
    description: deleteDownloads
      ? `「${title}」をライブラリから削除し、保存済みの本文も削除します。`
      : `「${title}」をライブラリから削除します。保存済みの本文は残ります。`,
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

function LibraryRow(props: { novel: data.Novel }) {
  const count = (): Count => {
    const value = data.unreadCount(props.novel);
    return value > 0 ? { before: "未読", value, after: "話" } : { after: "既読" };
  };
  return (
    <HoldMenu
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
        label="保存済みの本文も削除"
        destructive
        onSelect={() => {
          void confirmRemove(props.novel, true);
        }}
      />
    </HoldMenu>
  );
}

export function LibraryPage(props: { active: boolean; onOpenExplore?: () => void }) {
  const sourceFilter = signal("");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);
  const search = createSearch(() => props.active);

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
  const error = () =>
    result.error() ? data.toAppError(result.error(), "ライブラリを読み込めませんでした") : null;

  return (
    <View style={screen()}>
      <SearchForm search={search} />
      <If when={search.shown()}>
        <SearchResults search={search} place="library" />
      </If>
      <If when={!search.shown()}>
        <View style={screen()}>
          <View style={divider()}>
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
                onPress={() => search.ask(sourceFilter() === "kakuyomu" ? "kakuyomu" : "narou")}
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
          <List
            each={view().filtered}
            keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
            estimatedItemSize={92}
            style={{ flex: 1 }}
            contentStyle={{ paddingBottom: space.xxl }}
            header={
              <View>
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
                        ? "ライブラリに作品がありません"
                        : "条件に一致する作品がありません"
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
        </View>
      </If>
    </View>
  );
}
