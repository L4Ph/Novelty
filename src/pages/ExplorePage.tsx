import {
  batch,
  computed,
  createAnimatedValue,
  reduceMotion,
  signal,
  untracked,
  View,
  windowSize,
  type PanEvent,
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
import { PRESSED, THROWN, turnedTo, yielding } from "../ui/physics";
import { flex1, screen } from "../ui/theme";
import { createMarks, settings } from "../store";

const styles = {
  window: { ...flex1, overflow: "hidden" } as ViewStyle,
  /** They lie on one another, each moved to its place. */
  page: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as ViewStyle,
};

export function ExplorePage(props: { active: boolean; onOpenLibrary: () => void }) {
  const source = signal<data.Source>("narou");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);
  const search = createSearch(() => props.active);

  /** The rankings of the site, side by side. */
  const rankings = computed(() => {
    const [src, onlyRunning, genre] = [source(), onlyOngoing(), genreId()];
    return data.RANKING_TYPES[src].map(({ id, label, path }) => ({
      id,
      label,
      key: `${src}|${id}|${onlyRunning ? 1 : 0}|${genre}`,
      input: { source: src, path, onlyOngoing: onlyRunning, genreId: genre === "" ? null : genre },
    }));
  });
  /** How much is asked for of each ranking that came into view; the others are not fetched. */
  const asked = signal<Record<string, number>>({});

  /** The ranking the user looks at. */
  const current = signal(0);
  const width = signal(untracked(windowSize).width);
  /** Where the finger took the rankings: to the left, for the next. */
  const moved = createAnimatedValue(0);
  /** How far along they are, giving a little past either end. */
  const along = computed(() => {
    const end = rankings().length - 1;
    const past = [0.1, 0.25, 0.5, 1];
    return moved.interpolate({
      inputRange: [...past.map((x) => -end - x).reverse(), -end, 0, ...past].map(
        (at) => at * width(),
      ),
      outputRange: [
        ...past.map((x) => end + yielding(x)).reverse(),
        end,
        0,
        ...past.map((x) => -yielding(x)),
      ].map((at) => at * width()),
    });
  });

  const look = (...at: number[]) => {
    const fresh = rankings().filter(({ key }, i) => at.includes(i) && !(key in asked()));
    if (fresh.length === 0) return;
    asked.update((old) => ({ ...old, ...Object.fromEntries(fresh.map(({ key }) => [key, 1])) }));
  };
  /** Two rankings that stand in each other's place, while one further off comes in. */
  const swapped = signal<[number, number] | null>(null);
  const slotOf = (i: number) => {
    const [a, b] = swapped() ?? [i, i];
    if (i === a) return b;
    return i === b ? a : i;
  };
  /** How far the line under the tabs is behind the rankings: it goes all the way. */
  const behind = createAnimatedValue(0);
  /** Brings a ranking in, from where the finger left it if one did. */
  const goTo = async (i: number, how: Parameters<typeof moved.spring>[1] | null) => {
    look(current(), i);
    current.set(i);
    if (how === null || reduceMotion()) moved.set(-i * width());
    else if (!(await moved.spring(-i * width(), how)).finished) return;
    swapped.set(null);
  };
  /** To the ranking of a tab. One further off comes in from beside this one: nothing blank passes by. */
  const press = (i: number) => {
    const from = current();
    const beside = i - Math.sign(i - from);
    if (Math.abs(i - from) > 1 && !reduceMotion()) {
      batch(() => {
        swapped.set([from, beside]);
        moved.set(-beside * width());
        behind.set((from - beside) * width());
      });
      void behind.spring(0, PRESSED);
    } else {
      swapped.set(null);
    }
    void goTo(i, PRESSED);
  };
  const begin = (e: PanEvent) => {
    swapped.set(null);
    look(current() - Math.sign(e.translation.x || e.velocity.x));
  };
  const end = (e: PanEvent) => {
    const velocity = e.velocity.x;
    const to = e.cancelled
      ? current()
      : turnedTo(current(), -(e.value?.x ?? 0) / width(), velocity);
    void goTo(Math.max(0, Math.min(rankings().length - 1, to)), { ...THROWN, velocity });
  };

  const inLibrary = createMarks();
  const genres = computed(() => data.GENRES[source()]);

  const switchSource = (value: string) => {
    const next = value as data.Source;
    if (next === source()) return;
    current.set(0);
    source.set(next);
    onlyOngoing.set(false);
    genreId.set("");
    void goTo(0, null);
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
            onChange={(id) => press(rankings().findIndex((ranking) => ranking.id === id))}
            pages={{ along: along().add(behind), width: width() }}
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
          <View
            style={styles.window}
            onLayout={({ bounds }) => {
              if (bounds.size.width === width()) return;
              width.set(bounds.size.width);
              void goTo(current(), null);
            }}
            pan={{ x: moved }}
            onPanStart={begin}
            onPanEnd={end}
          >
            <Each of={rankings()} key={(ranking) => ranking.key}>
              {(ranking, i) => (
                <View
                  style={[
                    styles.page,
                    {
                      translate: [
                        along()
                          .mul(-1)
                          .add(slotOf(i()) * width()),
                        0,
                      ],
                      pointerEvents: i() === current() ? "auto" : "none",
                    },
                  ]}
                  accessibilityElementsHidden={i() !== current()}
                  importantForAccessibility={i() === current() ? "auto" : "no-hide-descendants"}
                >
                  <If when={i() === current() || asked()[ranking().key] !== undefined}>
                    <RankingList
                      pages={asked()[ranking().key] ?? 1}
                      input={ranking().input}
                      onLoadMore={() =>
                        asked.update((old) => ({
                          ...old,
                          [ranking().key]: (old[ranking().key] ?? 1) + 1,
                        }))
                      }
                      current={i() === current()}
                      inLibrary={inLibrary}
                    />
                  </If>
                </View>
              )}
            </Each>
          </View>
        </View>
      </If>
    </View>
  );
}
