import { computed, List, signal, View, type ViewStyle } from "nsh";
import {
  CloudSlash,
  Compass,
  MagnifyingGlass,
  SlidersHorizontal,
  WarningCircle,
} from "nsh-icon-phosphor";
import * as data from "../data";
import { FilterPanel } from "../components/FilterPanel";
import { NovelTile } from "../components/NovelTile";
import { createSearch, SearchForm, SearchResults } from "../components/Search";
import { SiteTabs } from "../components/SiteTabs";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { Tabs } from "../ui/Tabs";
import { Txt } from "../ui/Txt";
import { center, flex1, middle, screen, space } from "../ui/theme";
import { libraryRevision, settings } from "../store";

const styles = {
  failed: { ...center, gap: space.sm, padding: space.lg } as ViewStyle,
};

export function ExplorePage(props: { active: boolean; onOpenLibrary: () => void }) {
  const source = signal<data.Source>("narou");
  const rankingType = signal("d");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);
  const search = createSearch(() => props.active);
  const pageCount = signal(1);

  const cache = new Map<string, { novels: data.Novel[]; hasMore: boolean; nextPage: number }>();

  /** What is asked for. */
  const listKey = () => `${source()}|${rankingType()}|${onlyOngoing() ? 1 : 0}|${genreId()}`;

  const loaded = computed(async () => {
    const key = listKey();
    const src = source();
    const type = rankingType();
    const ongoing = onlyOngoing();
    const genre = genreId();
    const pages = pageCount();
    if (settings().isOfflineMode) {
      return { key, novels: [] as data.Novel[], hasMore: false, nextPage: 1 };
    }
    const out: data.Novel[] = [];
    let hasMore = false;
    let nextPage = 1;
    for (let i = 0; i < pages; i += 1) {
      const cacheKey = `${key}|${i}|${nextPage}`;
      let page = cache.get(cacheKey);
      if (!page) {
        page = await data.fetchRankingPage(src, type, nextPage, {
          showOnlyOngoing: ongoing,
          genreId: genre === "" ? null : genre,
        });
        cache.set(cacheKey, page);
      }
      out.push(...page.novels);
      hasMore = page.hasMore;
      nextPage = page.nextPage;
      if (!hasMore) break;
    }
    return { key, novels: data.uniqueWorks(out), hasMore, nextPage };
  });
  /** The list asked for, once some of it is there: until then `loaded` holds the one before. */
  const ranking = () => (loaded()?.key === listKey() ? loaded() : undefined);

  const libSet = computed(async () => {
    libraryRevision();
    const all = await data.library();
    return new Set(all.map((n) => `${n.source}:${n.workId}`));
  });

  const genres = computed(() => data.GENRES[source()]);

  const switchSource = (value: string) => {
    const next = value as data.Source;
    if (next === source()) return;
    source.set(next);
    rankingType.set(data.RANKING_TYPES[next][0].id);
    onlyOngoing.set(false);
    genreId.set("");
    pageCount.set(1);
  };

  const loadMore = () => {
    const current = ranking();
    if (!current || loaded.loading() || !current.hasMore) return;
    pageCount.update((p) => p + 1);
  };

  const error = () =>
    loaded.error() ? data.toAppError(loaded.error(), "ランキングを取得できませんでした") : null;

  return (
    <View style={screen()}>
      <SearchForm search={search} />
      <If when={search.shown()}>
        <SearchResults search={search} place="explore" />
      </If>
      <If when={!search.shown() && settings().isOfflineMode}>
        <EmptyState
          icon={CloudSlash}
          title="オフラインモード中は検索・ランキングを利用できません"
          description="ライブラリの保存済み作品は読めます。"
          action={
            <Button label="ライブラリに戻る" variant="outline" onPress={props.onOpenLibrary} />
          }
        />
      </If>
      <If when={!search.shown() && !settings().isOfflineMode}>
        <View style={screen()}>
          <SiteTabs
            label="サイト"
            value={source()}
            onChange={switchSource}
            options={[
              { value: "narou", label: "なろう" },
              { value: "kakuyomu", label: "カクヨム" },
            ]}
          >
            <IconButton icon={MagnifyingGlass} label="検索" onPress={() => search.ask(source())} />
            <IconButton
              icon={SlidersHorizontal}
              label="絞り込み"
              // Lit while the list is narrowed, open or not.
              on={filterOpen() || onlyOngoing() || genreId() !== ""}
              expanded={filterOpen()}
              onPress={() => filterOpen.set(!filterOpen())}
            />
          </SiteTabs>
          <Tabs
            label="ランキング種別"
            value={rankingType()}
            options={data.RANKING_TYPES[source()].map((t) => ({ value: t.id, label: t.label }))}
            onChange={(value) => {
              rankingType.set(value);
              pageCount.set(1);
            }}
          />
          <FilterPanel
            open={filterOpen()}
            onClose={() => filterOpen.set(false)}
            onlyOngoing={onlyOngoing()}
            genreId={genreId()}
            genres={genres()}
            onChange={(ongoing, genre) => {
              onlyOngoing.set(ongoing);
              genreId.set(genre);
              pageCount.set(1);
            }}
          />
          <If when={loaded.loading() && !ranking()}>
            <View style={middle}>
              <Loading />
            </View>
          </If>
          <If when={error() !== null && !ranking()}>
            <EmptyState
              icon={WarningCircle}
              title={error()?.title ?? "エラーが発生しました"}
              description={error()?.message ?? ""}
              action={<Button label="再試行" variant="outline" onPress={() => loaded.refetch()} />}
            />
          </If>
          <If when={ranking()?.novels.length === 0}>
            <EmptyState
              icon={Compass}
              title="作品が見つかりませんでした"
              description="絞り込み条件を変えてください。"
            />
          </If>
          <List
            each={ranking()?.novels ?? []}
            keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
            estimatedItemSize={92}
            style={flex1}
            contentStyle={{ paddingBottom: space.xxl }}
            onLoadMore={loadMore}
            loadMoreThreshold={1.5}
            footer={
              <View>
                <If when={ranking() !== undefined && loaded.loading()}>
                  <Loading />
                </If>
                <If when={ranking() !== undefined && error() !== null}>
                  <View style={styles.failed}>
                    <Txt role="alert" kind="small" tone="muted">
                      続きを取得できませんでした
                    </Txt>
                    <Button label="再試行" variant="outline" onPress={() => loaded.refetch()} />
                  </View>
                </If>
              </View>
            }
          >
            {(n: () => data.Novel, i: () => number) => (
              <NovelTile
                novel={n()}
                place="explore"
                rank={i() + 1}
                inLibrary={libSet()?.has(`${n().source}:${n().workId}`) ?? false}
              />
            )}
          </List>
        </View>
      </If>
    </View>
  );
}
