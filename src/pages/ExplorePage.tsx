import {
  computed,
  createAnimatedValue,
  reduceMotion,
  Scroll,
  signal,
  untracked,
  View,
  windowSize,
  type ScrollRef,
  type ViewStyle,
} from "nsh";
import { CloudSlash, MagnifyingGlass, SlidersHorizontal } from "nsh-icon-phosphor";
import * as data from "../data";
import { FilterPanel } from "../components/FilterPanel";
import { RankingList } from "../components/RankingList";
import { createSearch, SearchForm, SearchResults } from "../components/Search";
import { SiteTabs } from "../components/SiteTabs";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Tabs } from "../ui/Tabs";
import { flex1, row, screen } from "../ui/theme";
import { libraryRevision, settings } from "../store";

const styles = { pages: { ...row, flexGrow: 1, alignItems: "stretch" } as ViewStyle };

export function ExplorePage(props: { active: boolean; onOpenLibrary: () => void }) {
  const source = signal<data.Source>("narou");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);
  const search = createSearch(() => props.active);

  const cache = new Map<string, { novels: data.Novel[]; hasMore: boolean; nextPage: number }>();

  /** The rankings of the site, side by side. */
  const rankings = computed(() => {
    const [src, ongoing, genre] = [source(), onlyOngoing(), genreId()];
    return data.RANKING_TYPES[src].map(({ id, label }) => {
      const key = `${src}|${id}|${ongoing ? 1 : 0}|${genre}`;
      const load = async (pages: number) => {
        const out: data.Novel[] = [];
        let hasMore = true;
        let nextPage = 1;
        for (let i = 0; i < pages && hasMore; i += 1) {
          const cacheKey = `${key}|${i}|${nextPage}`;
          let page = cache.get(cacheKey);
          if (!page) {
            page = await data.fetchRankingPage(src, id, nextPage, {
              showOnlyOngoing: ongoing,
              genreId: genre === "" ? null : genre,
            });
            cache.set(cacheKey, page);
          }
          out.push(...page.novels);
          hasMore = page.hasMore;
          nextPage = page.nextPage;
        }
        return { novels: data.uniqueWorks(out), hasMore };
      };
      return { id, label, key, load };
    });
  });
  /** How much is asked for of each ranking that came into view; the others are not fetched. */
  const asked = signal<Record<string, number>>({});

  /** The ranking the user looks at. */
  const current = signal(0);
  const width = signal(untracked(windowSize).width);
  const scroll = createAnimatedValue(0);
  let pager: ScrollRef | null = null;
  /** On the way to a tab that was pressed: what passes by is not looked at. */
  let passing = false;
  const arrive = () => {
    passing = false;
  };

  const look = (...at: number[]) => {
    const fresh = rankings().filter(({ key }, i) => at.includes(i) && !(key in asked()));
    if (fresh.length === 0) return;
    asked.update((old) => ({ ...old, ...Object.fromEntries(fresh.map(({ key }) => [key, 1])) }));
  };
  const goTo = (i: number, animated: boolean) => {
    passing = true;
    look(current(), i);
    current.set(i);
    pager?.scrollTo({ x: i * width(), animated });
  };
  const scrolledTo = (x: number) => {
    if (passing) return;
    const at = Math.max(0, Math.min(rankings().length - 1, x / width()));
    // At rest it is a hair beside the page: widths are not whole.
    look(current(), Math.floor(at + 0.01), Math.ceil(at - 0.01));
    current.set(Math.round(at));
  };

  const libSet = computed(async () => {
    libraryRevision();
    const all = await data.library();
    return new Set(all.map((n) => `${n.source}:${n.workId}`));
  });

  const genres = computed(() => data.GENRES[source()]);

  const switchSource = (value: string) => {
    const next = value as data.Source;
    if (next === source()) return;
    current.set(0);
    source.set(next);
    onlyOngoing.set(false);
    genreId.set("");
    goTo(0, false);
  };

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
            value={rankings()[current()].id}
            options={rankings().map(({ id, label }) => ({ value: id, label }))}
            onChange={(id) =>
              goTo(
                rankings().findIndex((ranking) => ranking.id === id),
                !reduceMotion(),
              )
            }
            pages={{ scroll, width: width() }}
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
            }}
          />
          <Scroll
            ref={(node: ScrollRef) => {
              pager = node;
            }}
            horizontal
            pagingEnabled
            disableIntervalMomentum
            scrollbar={false}
            style={flex1}
            contentOffset={{ x: untracked(current) * untracked(width) }}
            scrollValue={scroll}
            onLayout={({ bounds }) => {
              if (bounds.size.width === width()) return;
              width.set(bounds.size.width);
              goTo(current(), false);
            }}
            onScroll={(e) => scrolledTo(e.offset.x)}
            onScrollDragStart={arrive}
            onScrollEnd={arrive}
          >
            <View style={styles.pages}>
              <Each of={rankings()} key={(ranking) => ranking.key}>
                {(ranking, i) => (
                  <View
                    style={{ width: width() }}
                    accessibilityElementsHidden={i() !== current()}
                    importantForAccessibility={i() === current() ? "auto" : "no-hide-descendants"}
                  >
                    <If when={i() === current() || asked()[ranking().key] !== undefined}>
                      <RankingList
                        pages={asked()[ranking().key] ?? 1}
                        load={ranking().load}
                        onLoadMore={() =>
                          asked.update((old) => ({
                            ...old,
                            [ranking().key]: (old[ranking().key] ?? 1) + 1,
                          }))
                        }
                        current={i() === current()}
                        inLibrary={(n) => libSet()?.has(`${n.source}:${n.workId}`) ?? false}
                      />
                    </If>
                  </View>
                )}
              </Each>
            </View>
          </Scroll>
        </View>
      </If>
    </View>
  );
}
