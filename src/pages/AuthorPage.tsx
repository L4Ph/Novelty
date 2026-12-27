import {} from "nsh/base";
import { computed, Text, View , List } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { color, flex1 } from "../ui/theme";
import { libraryRevision, nav, settings } from "../store";

export function AuthorPage(props: { userId: number }) {
  const result = computed(async () => {
    libraryRevision();
    if (settings().isOfflineMode) throw new Error("オフラインモード中は作者の作品を取得できません");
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

  return (
    <AppPage title={title()}>
      <View style={flex1}>
        {result() === undefined && result.loading() ? (
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Loading />
          </View>
        ) : result.error() ? (
          <View style={flex1}>
            <EmptyState
              icon="circle-alert"
              title="作者の作品を取得できませんでした"
              description={String(result.error())}
            />
            <View style={{ alignItems: "center", paddingBottom: 24 }}>
              <Button label="再試行" variant="outline" onPress={() => result.refetch()} />
            </View>
          </View>
        ) : (result()?.length ?? 0) === 0 ? (
          <EmptyState icon="search" title="作品が見つかりませんでした" />
        ) : (
          <List
            each={result() ?? []}
            keyExtractor={(n: data.Novel, i: number) => `${n.source}:${n.workId}:${i}`}
            estimatedItemSize={86}
            style={flex1}
            header={
              <Text style={{ paddingHorizontal: 16, paddingVertical: 12, fontSize: 13, color: color.mutedFg() }}>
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
        )}
      </View>
    </AppPage>
  );
}
