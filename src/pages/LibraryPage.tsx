import { computed, signal } from "nsh";
import {
  Button,
  confirmAction,
  EmptyState,
  Entries,
  IconButton,
  screen,
  showError,
  SiteTabs,
  toast,
  View,
} from "novelty-ui";
import * as data from "../data";
import { FilterPanel } from "../components/FilterPanel";
import { NovelTile } from "../components/NovelTile";
import { createSearch, SearchForm, SearchResults } from "../components/Search";
import { libraryWorks, removeFromLibrary } from "../store";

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

function LibraryEntry(props: { novel: data.Novel }) {
  const unread = () => data.unreadCount(props.novel);
  return (
    <NovelTile
      novel={props.novel}
      place="library"
      note={unread() > 0 ? `未読${unread()}` : undefined}
      menu={[
        {
          label: "ライブラリから削除",
          onSelect: () => {
            void confirmRemove(props.novel, false);
          },
        },
        {
          label: "保存済みの本文も削除",
          destructive: true,
          onSelect: () => {
            void confirmRemove(props.novel, true);
          },
        },
      ]}
    />
  );
}

export function LibraryPage(props: { active: boolean; onOpenExplore?: () => void }) {
  const sourceFilter = signal<data.Source | "">("");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);
  const search = createSearch(() => props.active, "library");

  const shown = computed(() => {
    const [source, genre] = [sourceFilter(), genreId()];
    return libraryWorks().filter(
      (n) =>
        (source === "" || n.source === source) &&
        (!onlyOngoing() || n.end === 1) &&
        (genre === "" || n.genreId === genre),
    );
  });

  const genres = computed(() => data.GENRES[sourceFilter() || "narou"]);

  const setSource = (value: data.Source | "") => {
    sourceFilter.set(value);
    genreId.set("");
  };

  return (
    <View style={screen()}>
      <SearchForm search={search} />
      <If when={search.shown()}>
        <SearchResults search={search} place="library" />
      </If>
      <If when={!search.shown()}>
        <View style={screen()}>
          <SiteTabs
            label="サイトで絞り込み"
            value={sourceFilter()}
            onChange={({ value }) => setSource(value)}
            options={[
              { value: "", label: "すべて" },
              { value: "narou", label: "なろう" },
              { value: "kakuyomu", label: "カクヨム" },
            ]}
          >
            <IconButton icon="magnifyingGlass" label="検索" onPress={() => search.ask()} />
            <IconButton
              icon="slidersHorizontal"
              label="絞り込み"
              // Lit while the list is narrowed, open or not.
              on={filterOpen() || onlyOngoing() || genreId() !== ""}
              expanded={filterOpen()}
              onPress={() => filterOpen.set(!filterOpen())}
            />
          </SiteTabs>
          <Entries
            above="tabs"
            each={shown()}
            keyOf={(n) => `${n.source}:${n.workId}`}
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
                <If when={shown().length === 0}>
                  <EmptyState
                    icon="books"
                    title={
                      libraryWorks().length === 0
                        ? "ライブラリに作品がありません"
                        : "条件に一致する作品がありません"
                    }
                    description={
                      libraryWorks().length === 0
                        ? "「見つける」で探した作品を追加できます。"
                        : "絞り込みの条件を変えてみてください。"
                    }
                    action={
                      libraryWorks().length === 0 && props.onOpenExplore ? (
                        <Button
                          label="見つける"
                          variant="secondary"
                          onPress={props.onOpenExplore}
                        />
                      ) : undefined
                    }
                  />
                </If>
              </View>
            }
          >
            {(n) => <LibraryEntry novel={n()} />}
          </Entries>
        </View>
      </If>
    </View>
  );
}
