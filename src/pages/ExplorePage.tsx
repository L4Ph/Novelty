import { Collapsible, Tab, Tabs } from "nsh/base";
import { computed, List, Scroll, signal, Text, View } from "nsh";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { Segmented } from "../ui/Segmented";
import { SelectField } from "../ui/SelectField";
import { SwitchRow } from "../ui/SwitchRow";
import { color, divider, flex1, row, screen } from "../ui/theme";
import { libraryRevision, nav, settings } from "../store";

export function ExplorePage(props: { onOpenLibrary: () => void }) {
  const source = signal<data.Source>("narou");
  const rankingType = signal("d");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);
  const pageCount = signal(1);

  const cache = new Map<string, { novels: data.Novel[]; hasMore: boolean; nextPage: number }>();

  const ranking = computed(async () => {
    const src = source();
    const type = rankingType();
    const ongoing = onlyOngoing();
    const genre = genreId();
    const pages = pageCount();
    if (settings().isOfflineMode) {
      return { novels: [] as data.Novel[], hasMore: false, nextPage: 1 };
    }
    const key = `${src}|${type}|${ongoing ? 1 : 0}|${genre}`;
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
    return { novels: out, hasMore, nextPage };
  });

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
    if (!current || ranking.loading() || !current.hasMore) return;
    pageCount.update((p) => p + 1);
  };

  const openDetail = (n: data.Novel) => {
    nav.push({ name: "detail", source: n.source, workId: n.workId, title: n.title ?? "" });
  };

  return (
    <View style={screen()}>
      <If when={settings().isOfflineMode}>
        <EmptyState
          icon="cloud-off"
          title="オフラインモード中は検索・ランキングを利用できません"
          description="ライブラリの保存済み作品は読めます。"
        />
        <View style={{ alignItems: "center", paddingBottom: 24 }}>
          <Button label="ライブラリに戻る" variant="outline" onPress={props.onOpenLibrary} />
        </View>
      </If>
      <If when={!settings().isOfflineMode}>
        <View style={screen()}>
          <View style={[{ ...row, gap: 8, paddingHorizontal: 12, paddingVertical: 8 }, divider()]}>
            <Segmented
              label="サイト"
              value={source()}
              onChange={switchSource}
              options={[
                { value: "narou", label: "なろう" },
                { value: "kakuyomu", label: "カクヨム" },
              ]}
            />
            <View style={flex1} />
            <IconButton
              icon="search"
              label="検索"
              onPress={() => nav.push({ name: "search", query: { source: source() } })}
            />
            <IconButton
              icon="sliders-horizontal"
              label="絞り込み"
              variant={filterOpen() ? "secondary" : "ghost"}
              onPress={() => filterOpen.set(!filterOpen())}
            />
          </View>
          <Scroll horizontal scrollbar={false} style={divider()}>
            <Tabs
              orientation="horizontal"
              accessibilityLabel="ランキング種別"
              style={{ ...row, gap: 4, paddingHorizontal: 12 }}
              indicatorStyle={{ bottom: 0, height: 2, backgroundColor: color.primary() }}
            >
              {data.RANKING_TYPES[source()].map((type) => (
                <Tab
                  selected={rankingType() === type.id}
                  onPress={() => {
                    rankingType.set(type.id);
                    pageCount.set(1);
                  }}
                  style={{
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: 12,
                    backgroundColor: "transparent",
                  }}
                  activeStyle={{ opacity: 0.7 }}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: 500,
                      color: rankingType() === type.id ? color.fg() : color.mutedFg(),
                    }}
                  >
                    {type.label}
                  </Text>
                </Tab>
              ))}
            </Tabs>
          </Scroll>
          <Collapsible
            open={filterOpen()}
            reveal
            content={
              <View
                style={{
                  gap: 8,
                  paddingBottom: 12,
                  backgroundColor: color.card(),
                  ...divider(),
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
                <View style={{ paddingHorizontal: 16 }}>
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
                <View style={{ ...row, justifyContent: "flex-end", gap: 8, paddingHorizontal: 16 }}>
                  <Button
                    label="リセット"
                    variant="outline"
                    size="sm"
                    onPress={() => {
                      onlyOngoing.set(false);
                      genreId.set("");
                      pageCount.set(1);
                    }}
                  />
                  <Button label="適用" size="sm" onPress={() => filterOpen.set(false)} />
                </View>
              </View>
            }
          >
            <View />
          </Collapsible>
          <If when={ranking() === undefined && ranking.loading()}>
            <Loading />
          </If>
          <If when={ranking.error()}>
            <View style={flex1}>
              <EmptyState
                icon="circle-alert"
                title="ランキングを取得できませんでした"
                description={String(ranking.error() ?? "")}
              />
              <View style={{ alignItems: "center", paddingBottom: 24 }}>
                <Button label="再試行" variant="outline" onPress={() => ranking.refetch()} />
              </View>
            </View>
          </If>
          <If when={ranking() !== undefined && !ranking.error() && ranking()?.novels.length === 0}>
            <EmptyState
              icon="compass"
              title="作品が見つかりませんでした"
              description="絞り込み条件を変えてください。"
            />
          </If>
          <If when={(ranking()?.novels.length ?? 0) > 0}>
            <List
              each={ranking()?.novels ?? []}
              keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
              estimatedItemSize={86}
              style={{ flex: 1 }}
              onLoadMore={loadMore}
              loadMoreThreshold={1.5}
              footer={ranking.loading() ? <Loading label="読み込み中…" /> : null}
            >
              {(n: () => data.Novel, i: () => number) => (
                <NovelTile
                  novel={n()}
                  rank={i() + 1}
                  inLibrary={libSet()?.has(`${n().source}:${n().workId}`) ?? false}
                  onPress={() => openDetail(n())}
                />
              )}
            </List>
          </If>
        </View>
      </If>
    </View>
  );
}
