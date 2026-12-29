import { computed, List, signal, View } from "nsh";
import { Books, MagnifyingGlass, SlidersHorizontal, WarningCircle } from "nsh-icon-phosphor";
import { Shelf } from "novelty-native";
import * as data from "../data";
import { FilterPanel } from "../components/FilterPanel";
import { NovelTile, type Count } from "../components/NovelTile";
import { createSearch, SearchForm, SearchResults } from "../components/Search";
import { SiteTabs } from "../components/SiteTabs";
import { Button, IconButton } from "../ui/Button";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { HoldMenu, MenuItem } from "../ui/Menu";
import { divider, flex1, screen, space } from "../ui/theme";
import { toast } from "../ui/toasts";
import { follow, removeFromLibrary } from "../store";

async function confirmRemove(novel: data.Novel, deleteDownloads: boolean) {
  const title = novel.title ?? novel.workId;
  const ok = await confirmAction({
    title: "ライブラリから削除",
    description: deleteDownloads
      ? `「${title}」をライブラリから削除し、保存済みの本文も削除します。`
      : `「${title}」をライブラリから削除します。保存済みの本文は残ります。`,
    confirmLabel: "削除",
    destructive: deleteDownloads,
  });
  if (!ok) return;
  try {
    await removeFromLibrary(novel, deleteDownloads);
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
      title={props.novel.title ?? props.novel.workId}
      trigger={
        <NovelTile
          novel={props.novel}
          place="library"
          note={props.novel.writer ?? ""}
          count={count()}
        />
      }
    >
      <MenuItem
        label="ライブラリから削除"
        onSelect={() => {
          void confirmRemove(props.novel, false);
        }}
      />
      <MenuItem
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
    follow("library", "history");
    const src = sourceFilter();
    const ongoing = onlyOngoing();
    const genre = genreId();
    const all = await Shelf.library();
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
                icon={MagnifyingGlass}
                label="検索"
                onPress={() => search.ask(sourceFilter() === "kakuyomu" ? "kakuyomu" : "narou")}
              />
              <IconButton
                icon={SlidersHorizontal}
                label="絞り込み"
                // Lit while the list is narrowed, open or not.
                on={filterOpen() || onlyOngoing() || genreId() !== ""}
                expanded={filterOpen()}
                onPress={() => filterOpen.set(!filterOpen())}
              />
            </SiteTabs>
          </View>
          <List
            each={view().filtered}
            keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
            estimatedItemSize={92}
            style={flex1}
            contentStyle={{ paddingBottom: space.xxl }}
            header={
              <View>
                <FilterPanel
                  open={filterOpen()}
                  onClose={() => filterOpen.set(false)}
                  onlyOngoing={onlyOngoing()}
                  genreId={genreId()}
                  genres={genres()}
                  onChange={(ongoing, genre) => {
                    onlyOngoing.set(ongoing);
                    genreId.set(genre);
                  }}
                />
                <If when={result() === undefined && result.loading()}>
                  <Loading />
                </If>
                <If when={error() !== null}>
                  <EmptyState
                    icon={WarningCircle}
                    title={error()?.title ?? "エラーが発生しました"}
                    description={error()?.message ?? ""}
                    action={
                      <Button label="再試行" variant="outline" onPress={() => result.refetch()} />
                    }
                  />
                </If>
                <If when={result() !== undefined && !error() && view().filtered.length === 0}>
                  <EmptyState
                    icon={Books}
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
