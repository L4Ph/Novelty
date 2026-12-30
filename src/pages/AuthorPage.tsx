import { computed } from "nsh";
import {
  Button,
  EmptyState,
  Entries,
  flex1,
  Loading,
  middle,
  SectionHeader,
  View,
} from "novelty-ui";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { settings, worksBy } from "../store";

export function AuthorPage(props: { userId: number }) {
  const result = computed(async () => {
    if (settings().isOfflineMode) throw new Error("オフライン");
    return await worksBy(props.userId);
  });

  const title = () => {
    const list = result();
    if (list && list.length > 0 && list[0].writer) return list[0].writer as string;
    return "作者の作品";
  };

  const error = () =>
    result.error() ? data.toAppError(result.error(), "作者の作品を読み込めませんでした") : null;

  return (
    <AppPage title={title()}>
      <View style={flex1}>
        <If when={result() === undefined && result.loading()}>
          <View style={middle}>
            <Loading />
          </View>
        </If>
        <If when={error() !== null}>
          <EmptyState
            icon="warningCircle"
            title={error()?.title ?? "エラーが発生しました"}
            description={error()?.message ?? ""}
            action={<Button label="再試行" variant="secondary" onPress={() => result.refetch()} />}
          />
        </If>
        <If when={result() !== undefined && !error() && (result()?.length ?? 0) === 0}>
          <EmptyState icon="magnifyingGlass" title="作品が見つかりませんでした" />
        </If>
        <If when={(result()?.length ?? 0) > 0}>
          <Entries
            above="edge"
            each={result() ?? []}
            keyOf={(n) => `${n.source}:${n.workId}`}
            header={<SectionHeader title={`${result()?.length ?? 0}作品`} />}
          >
            {/* They are all by the one the page is named after. */}
            {(n) => <NovelTile novel={n()} place="author" about="" />}
          </Entries>
        </If>
      </View>
    </AppPage>
  );
}
