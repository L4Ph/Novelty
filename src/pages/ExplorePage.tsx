import { Disclosure } from "../ui/Disclosure";
import { computed, List, signal, Text, View } from "nsh";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { TabHeader } from "../components/PageHeader";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { Segmented } from "../ui/Segmented";
import { SelectField } from "../ui/SelectField";
import { SwitchRow } from "../ui/SwitchRow";
import { Tabs } from "../ui/Tabs";
import { color, finish, flex1, row, screen, space, type } from "../ui/theme";
import { libraryRevision, nav, settings } from "../store";

export function ExplorePage(props: { onOpenLibrary: () => void }) {
  const source = signal<data.Source>("narou");
  const rankingType = signal("d");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);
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
  const point = () => data.RANKING_TYPES[source()].find((t) => t.id === rankingType())?.point;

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
      <If when={settings().isOfflineMode}>
        <EmptyState
          icon="cloud-off"
          title="オフラインモード中は検索・ランキングを利用できません"
          description="ライブラリの保存済み作品は読めます。"
          action={
            <Button label="ライブラリに戻る" variant="outline" onPress={props.onOpenLibrary} />
          }
        />
      </If>
      <If when={!settings().isOfflineMode}>
        <View style={screen()}>
          <TabHeader title="見つける">
            <IconButton
              icon="search"
              label="検索"
              onPress={() => nav.push({ name: "search", query: { source: source() } })}
            />
            <IconButton
              icon="sliders-horizontal"
              label="絞り込み"
              selected={filterOpen()}
              expanded={filterOpen()}
              onPress={() => filterOpen.set(!filterOpen())}
            />
          </TabHeader>
          <View style={{ paddingHorizontal: space.lg }}>
            <Segmented
              label="サイト"
              value={source()}
              onChange={switchSource}
              options={[
                { value: "narou", label: "なろう" },
                { value: "kakuyomu", label: "カクヨム" },
              ]}
            />
          </View>
          <Tabs
            label="ランキング種別"
            value={rankingType()}
            options={data.RANKING_TYPES[source()].map((t) => ({ value: t.id, label: t.label }))}
            onChange={(value) => {
              rankingType.set(value);
              pageCount.set(1);
            }}
          />
          <Disclosure
            open={filterOpen()}
            content={
              <View
                style={{
                  ...finish.card(),
                  gap: space.md,
                  marginHorizontal: space.lg,
                  marginTop: space.sm,
                  paddingTop: space.xs,
                  paddingBottom: space.lg,
                }}
              >
                <SwitchRow
                  title="連載中のみ"
                  checked={onlyOngoing()}
                  onChange={(checked) => {
                    onlyOngoing.set(checked);
                    pageCount.set(1);
                  }}
                />
                <View style={{ paddingHorizontal: space.lg }}>
                  <SelectField
                    label="ジャンル"
                    value={genreId()}
                    onChange={(value) => {
                      genreId.set(value);
                      pageCount.set(1);
                    }}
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
                      pageCount.set(1);
                    }}
                  />
                  <Button label="閉じる" variant="outline" onPress={() => filterOpen.set(false)} />
                </View>
              </View>
            }
          />
          <If when={loaded.loading() && !ranking()}>
            <View style={{ ...flex1, justifyContent: "center" }}>
              <Loading />
            </View>
          </If>
          <If when={error() !== null && !ranking()}>
            <EmptyState
              icon="circle-alert"
              title={error()?.title ?? "エラーが発生しました"}
              description={error()?.message ?? ""}
              action={<Button label="再試行" variant="outline" onPress={() => loaded.refetch()} />}
            />
          </If>
          <If when={ranking()?.novels.length === 0}>
            <EmptyState
              icon="compass"
              title="作品が見つかりませんでした"
              description="絞り込み条件を変えてください。"
            />
          </If>
          <List
            each={ranking()?.novels ?? []}
            keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
            estimatedItemSize={92}
            style={{ flex: 1 }}
            contentStyle={{ paddingVertical: space.md }}
            onLoadMore={loadMore}
            loadMoreThreshold={1.5}
            footer={
              <View>
                <If when={ranking() !== undefined && loaded.loading()}>
                  <Loading label="読み込み中…" compact />
                </If>
                <If when={ranking() !== undefined && error() !== null}>
                  <View style={{ alignItems: "center", gap: space.sm, padding: space.lg }}>
                    <Text role="alert" style={{ ...type.footnote, color: color.mutedFg() }}>
                      続きを取得できませんでした
                    </Text>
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
                first={i() === 0}
                last={i() === (ranking()?.novels.length ?? 0) - 1}
                rank={i() + 1}
                point={n()[point() ?? "allPoint"]}
                inLibrary={libSet()?.has(`${n().source}:${n().workId}`) ?? false}
              />
            )}
          </List>
        </View>
      </If>
    </View>
  );
}
