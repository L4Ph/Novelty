import { computed, List, View, type ViewStyle } from "nsh";
import { Compass, WarningCircle } from "nsh-icon-phosphor";
import { Shelf, type RankingInput } from "novelty-native";
import * as data from "../data";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { Txt } from "../ui/Txt";
import { center, flex1, middle, screen, space } from "../ui/theme";
import { NovelTile } from "./NovelTile";

const styles = {
  failed: { ...center, gap: space.sm, padding: space.lg } as ViewStyle,
};

/** One ranking, with its own place and its own end. */
export function RankingList(props: {
  /** How much of it is asked for. */
  pages: number;
  input: RankingInput;
  onLoadMore: () => void;
  /** Of the rankings side by side, the one the user looks at. */
  current: boolean;
  inLibrary: (novel: data.Novel) => boolean;
}) {
  // By itself: the number of another ranking must not ask for this one again.
  const pages = computed(() => props.pages);
  const ranking = computed(async () => Shelf.ranking(props.input, pages()));
  const error = () =>
    ranking.error() ? data.toAppError(ranking.error(), "ランキングを取得できませんでした") : null;

  return (
    <View style={screen()}>
      <If when={ranking.loading() && !ranking()}>
        <View style={middle}>
          <Loading />
        </View>
      </If>
      <If when={error() !== null && !ranking()}>
        <EmptyState
          icon={WarningCircle}
          title={error()?.title ?? "エラーが発生しました"}
          description={error()?.message ?? ""}
          action={<Button label="再試行" variant="outline" onPress={() => ranking.refetch()} />}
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
        onLoadMore={() => {
          if (ranking()?.hasMore && !ranking.loading()) props.onLoadMore();
        }}
        loadMoreThreshold={1.5}
        footer={
          <View>
            <If when={ranking() !== undefined && ranking.loading()}>
              <Loading />
            </If>
            <If when={ranking() !== undefined && error() !== null}>
              <View style={styles.failed}>
                <Txt role="alert" kind="small" tone="muted">
                  続きを取得できませんでした
                </Txt>
                <Button label="再試行" variant="outline" onPress={() => ranking.refetch()} />
              </View>
            </If>
          </View>
        }
      >
        {(n: () => data.Novel, i: () => number) => (
          <NovelTile
            novel={n()}
            place="explore"
            named={props.current}
            rank={i() + 1}
            inLibrary={props.inLibrary(n())}
          />
        )}
      </List>
    </View>
  );
}
