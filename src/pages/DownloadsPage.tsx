import { computed, List, safeAreaInsets, signal, View, type ViewStyle } from "nsh";
import type { Saving } from "novelty-works";
import {
  Button,
  divider,
  EmptyState,
  flex1,
  Loading,
  middle,
  ProgressBar,
  RowButton,
  screen,
  space,
  Tabs,
  Txt,
} from "novelty-ui";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { keyOf, loadSaved, openWork, savedWorks, savingWorks, titleKey } from "../store";

const styles = {
  state: { gap: space.xs } satisfies ViewStyle,
  content: {
    gap: space.xs,
    paddingHorizontal: space.page,
    paddingVertical: space.lg,
  } satisfies ViewStyle,
};

type Row = { kind: "saving"; it: Saving } | { kind: "saved"; it: data.SavedWork };

function DownloadRow(props: { item: () => Row }) {
  const current = () => props.item();
  const state = () => current().it as Saving;
  const summary = () => current().it as data.SavedWork;
  return (
    <View>
      <If when={current().kind === "saved"}>
        <NovelTile
          novel={summary().novel}
          place="downloads"
          note={`${summary().totalEpisodes}話中${summary().successCount}話を保存済み`}
        >
          <ProgressBar
            value={
              summary().totalEpisodes > 0
                ? (summary().successCount / summary().totalEpisodes) * 100
                : 0
            }
            label="保存の進み具合"
          />
        </NovelTile>
      </If>
      <If when={current().kind === "saving"}>
        <View style={divider()}>
          <RowButton onPress={() => openWork(state(), "downloads")} label={state().title}>
            <View style={styles.content}>
              <View
                testID={titleKey(state(), "downloads")}
                sharedBounds={titleKey(state(), "downloads")}
              >
                <Txt weight="semibold">{state().title}</Txt>
              </View>
              <View style={styles.state}>
                <Txt kind="small" tone="muted">
                  {`${state().total}話中${state().current}話`}
                </Txt>
                <ProgressBar
                  value={state().total > 0 ? (state().current / state().total) * 100 : 0}
                  label="保存の進み具合"
                />
                {state().error ? (
                  <Txt
                    role="alert"
                    accessibilityLiveRegion="assertive"
                    kind="small"
                    tone="destructive"
                  >
                    {state().error ?? ""}
                  </Txt>
                ) : null}
              </View>
            </View>
          </RowButton>
        </View>
      </If>
    </View>
  );
}

export function DownloadsPage() {
  const insets = safeAreaInsets();
  const tab = signal<"some" | "all">("some");

  const loaded = computed(async () => {
    await loadSaved();
    return true;
  });
  /** Those on their way first, or that stopped short; the others have some episodes. */
  const rows = computed((): Row[] => {
    const saving = savingWorks();
    const keys = new Set(saving.map(keyOf));
    return [
      ...saving.map((it): Row => ({ kind: "saving", it })),
      ...(savedWorks()?.some ?? [])
        .filter((it) => !keys.has(keyOf(it)))
        .map((it): Row => ({ kind: "saved", it })),
    ];
  });
  const whole = () => savedWorks()?.all ?? [];
  const loading = () => savedWorks() === null && loaded.loading();
  const error = () =>
    loaded.error() ? data.toAppError(loaded.error(), "保存した作品を読み込めませんでした") : null;

  return (
    <AppPage title="保存した作品">
      <View style={screen()}>
        <Tabs
          label="保存した作品"
          value={tab()}
          onChange={({ value }) => tab.set(value)}
          options={[
            { value: "some", label: "一部を保存" },
            { value: "all", label: "全話を保存" },
          ]}
        />
        <If when={error() !== null}>
          <EmptyState
            icon="warningCircle"
            title={error()?.title ?? "エラーが発生しました"}
            description={error()?.message ?? ""}
            action={<Button label="再試行" variant="outline" onPress={() => loaded.refetch()} />}
          />
        </If>
        <If when={error() === null && tab() === "some"}>
          <If when={loading()}>
            <View style={middle}>
              <Loading />
            </View>
          </If>
          <If when={savedWorks() !== null && rows().length === 0}>
            <EmptyState icon="downloadSimple" title="一部だけ保存した作品はありません" />
          </If>
          <If when={rows().length > 0}>
            <List
              each={rows()}
              keyExtractor={(row: Row) => keyOf(row.it)}
              estimatedItemSize={96}
              style={flex1}
              contentStyle={{ paddingBottom: insets().bottom + space.xl }}
            >
              {(item: () => Row) => <DownloadRow item={item} />}
            </List>
          </If>
        </If>
        <If when={error() === null && tab() === "all"}>
          <If when={loading()}>
            <View style={middle}>
              <Loading />
            </View>
          </If>
          <If when={savedWorks() !== null && whole().length === 0}>
            <EmptyState icon="downloadSimple" title="全話を保存した作品はありません" />
          </If>
          <If when={whole().length > 0}>
            <List
              each={whole()}
              keyExtractor={(s: data.SavedWork) => `${s.source}:${s.workId}`}
              estimatedItemSize={92}
              style={flex1}
              contentStyle={{ paddingBottom: insets().bottom + space.xl }}
            >
              {(s: () => data.SavedWork) => <NovelTile novel={s().novel} place="downloads" />}
            </List>
          </If>
        </If>
      </View>
    </AppPage>
  );
}
