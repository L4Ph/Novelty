import { computed, List, safeAreaInsets, View } from "nsh";
import { MagnifyingGlass, WarningCircle } from "nsh-icon-phosphor";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { Txt } from "../ui/Txt";
import { flex1, middle, space } from "../ui/theme";
import { libraryRevision, settings } from "../store";

export function AuthorPage(props: { userId: number }) {
  const insets = safeAreaInsets();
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
          <View style={middle}>
            <Loading />
          </View>
        </If>
        <If when={error() !== null}>
          <EmptyState
            icon={WarningCircle}
            title={error()?.title ?? "エラーが発生しました"}
            description={error()?.message ?? ""}
            action={<Button label="再試行" variant="outline" onPress={() => result.refetch()} />}
          />
        </If>
        <If when={result() !== undefined && !error() && (result()?.length ?? 0) === 0}>
          <EmptyState icon={MagnifyingGlass} title="作品が見つかりませんでした" />
        </If>
        <If when={(result()?.length ?? 0) > 0}>
          <List
            each={result() ?? []}
            keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
            estimatedItemSize={92}
            style={flex1}
            contentStyle={{ paddingBottom: insets().bottom + space.xl }}
            header={
              <Txt
                kind="small"
                tone="muted"
                style={{ paddingHorizontal: space.page, paddingTop: space.md }}
              >
                {`${result()?.length ?? 0}作品`}
              </Txt>
            }
          >
            {(n: () => data.Novel) => (
              <NovelTile
                novel={n()}
                place="author"
                inLibrary={libKeys()?.has(`${n().source}:${n().workId}`) ?? false}
              />
            )}
          </List>
        </If>
      </View>
    </AppPage>
  );
}
