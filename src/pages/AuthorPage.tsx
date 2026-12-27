import { computed, List, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { color, flex1, space, type } from "../ui/theme";
import { libraryRevision, nav, settings } from "../store";

export function AuthorPage(props: { userId: number }) {
  const result = computed(async () => {
    libraryRevision();
    if (settings().isOfflineMode) {
      throw new data.OfflineError();
    }
    return await data.fetchAuthorNovels(props.userId);
  });

  const libKeys = computed(async () => {
    libraryRevision();
    const all = await data.library();
    return new Set(all.map((n) => `${n.source}:${n.workId}`));
  });

  const title = () => {
    const list = result();
    if (list && list.length > 0 && list[0].writer) return list[0].writer as string;
    return "作者の作品";
  };

  const error = () =>
    result.error() ? data.toAppError(result.error(), "作者の作品を取得できませんでした") : null;

  return (
    <AppPage title={title()}>
      <View style={flex1}>
        <If when={result() === undefined && result.loading()}>
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Loading />
          </View>
        </If>
        <If when={error() !== null}>
          <EmptyState
            icon="circle-alert"
            title={error()?.title ?? "エラーが発生しました"}
            description={error()?.message ?? ""}
            action={<Button label="再試行" variant="outline" onPress={() => result.refetch()} />}
          />
        </If>
        <If when={result() !== undefined && !error() && (result()?.length ?? 0) === 0}>
          <EmptyState icon="search" title="作品が見つかりませんでした" />
        </If>
        <If when={(result()?.length ?? 0) > 0}>
          <List
            each={result() ?? []}
            keyExtractor={(n: data.Novel, i: number) => `${n.source}:${n.workId}:${i}`}
            estimatedItemSize={86}
            style={flex1}
            header={
              <Text
                style={{
                  paddingHorizontal: space.lg,
                  paddingVertical: space.md,
                  ...type.footnote,
                  color: color.mutedFg(),
                }}
              >
                {`${result()?.length ?? 0}作品`}
              </Text>
            }
          >
            {(n: () => data.Novel) => (
              <NovelTile
                novel={n()}
                inLibrary={libKeys()?.has(`${n().source}:${n().workId}`) ?? false}
                onPress={() =>
                  nav.push({
                    name: "detail",
                    source: n().source,
                    workId: n().workId,
                    title: n().title ?? "",
                  })
                }
              />
            )}
          </List>
        </If>
      </View>
    </AppPage>
  );
}
