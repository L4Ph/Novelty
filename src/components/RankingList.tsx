import { computed, List, View, type ViewStyle } from "nsh";
import {
  Button,
  center,
  EmptyState,
  flex1,
  Loading,
  middle,
  screen,
  Separator,
  space,
  Txt,
} from "novelty-ui";
import * as data from "../data";
import { inLibrary, ranking as askRanking } from "../store";
import { NovelTile } from "./NovelTile";

const styles = {
  /** Under the titles, past the ranks. */
  line: { marginLeft: space.lg + space.xl + space.md },
  failed: { ...center, gap: space.sm, padding: space.md } satisfies ViewStyle,
};

/** One ranking, with its own place and its own end. */
export function RankingList(props: {
  /** How much of it is asked for. */
  pages: number;
  input: data.RankingInput;
  onLoadMore: () => void;
  /** Of the rankings side by side, the one the user looks at. */
  current: boolean;
}) {
  // By itself: the number of another ranking must not ask for this one again.
  const pages = computed(() => props.pages);
  const ranking = computed(async () => askRanking(props.input, pages()));
  const error = () =>
    ranking.error() ? data.toAppError(ranking.error(), "ランキングを読み込めませんでした") : null;

  return (
    <View style={screen()}>
      <If when={ranking.loading() && !ranking()}>
        <View style={middle}>
          <Loading />
        </View>
      </If>
      <If when={error() !== null && !ranking()}>
        <EmptyState
          icon="warningCircle"
          title={error()?.title ?? "エラーが発生しました"}
          description={error()?.message ?? ""}
          action={<Button label="再試行" variant="secondary" onPress={() => ranking.refetch()} />}
        />
      </If>
      <If when={ranking()?.novels.length === 0}>
        <EmptyState
          icon="compass"
          title="作品が見つかりませんでした"
          description="絞り込みの条件を変えてみてください。"
        />
      </If>
      <List
        each={ranking()?.novels ?? []}
        keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
        estimatedItemSize={92}
        separator={() => <Separator style={styles.line} />}
        style={flex1}
        contentStyle={{ paddingBottom: space.xl }}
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
                  続きを読み込めませんでした
                </Txt>
                <Button label="再試行" variant="secondary" onPress={() => ranking.refetch()} />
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
            inLibrary={inLibrary(n())}
          />
        )}
      </List>
    </View>
  );
}
