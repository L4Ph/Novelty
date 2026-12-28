import { computed, List, safeAreaInsets, signal, View, type ViewStyle } from "nsh";
import { DownloadSimple, WarningCircle } from "nsh-icon-phosphor";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { ProgressBar } from "../ui/ProgressBar";
import { RowButton } from "../ui/RowButton";
import { Tabs } from "../ui/Tabs";
import { Txt } from "../ui/Txt";
import { divider, flex1, middle, screen, space } from "../ui/theme";
import {
  activeDownloads,
  downloadKey,
  downloadsRevision,
  failedDownloads,
  openWork,
  titleKey,
  type DownloadState,
} from "../store";

const styles = {
  state: { gap: space.xs } as ViewStyle,
  press: {
    gap: space.xs,
    paddingHorizontal: space.page,
    paddingVertical: space.lg,
  } as ViewStyle,
};

type Row =
  | { kind: "active"; d: DownloadState }
  | { kind: "failed"; d: DownloadState }
  | { kind: "partial"; s: data.DownloadSummary };

function DownloadRow(props: { item: () => Row }) {
  const current = () => props.item();
  const state = () => (current() as { kind: "active" | "failed"; d: DownloadState }).d;
  const summary = () => (current() as { kind: "partial"; s: data.DownloadSummary }).s;
  return (
    <View>
      <If when={current().kind === "partial"}>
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
      <If when={current().kind !== "partial"}>
        <View style={divider()}>
          <RowButton
            onPress={() => openWork(state(), "downloads")}
            accessibilityLabel={state().title}
            style={styles.press}
          >
            <>
              <Txt
                testID={titleKey(state(), "downloads")}
                sharedBounds={titleKey(state(), "downloads")}
                weight={600}
              >
                {state().title}
              </Txt>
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
                    {state().error}
                  </Txt>
                ) : null}
              </View>
            </>
          </RowButton>
        </View>
      </If>
    </View>
  );
}

export function DownloadsPage() {
  const insets = safeAreaInsets();
  const tab = signal<"some" | "all">("some");

  const partial = computed(async () => {
    downloadsRevision();
    return await data.downloadSummaries(1);
  });
  const completed = computed(async () => {
    downloadsRevision();
    return await data.downloadSummaries(2);
  });
  const active = computed(() => activeDownloads());
  const failed = computed(() => failedDownloads());

  const rows = () => {
    const out: Row[] = [];
    for (const d of active()) out.push({ kind: "active", d });
    const activeKeys = new Set(active().map((d) => downloadKey(d.source, d.workId)));
    const failedKeys = new Set(failed().map((d) => downloadKey(d.source, d.workId)));
    for (const d of failed()) {
      if (!activeKeys.has(downloadKey(d.source, d.workId))) out.push({ kind: "failed", d });
    }
    for (const s of partial() ?? []) {
      const key = downloadKey(s.source, s.workId);
      if (!activeKeys.has(key) && !failedKeys.has(key)) out.push({ kind: "partial", s });
    }
    return out;
  };

  const error = () => {
    if (partial.error()) {
      return data.toAppError(partial.error(), "保存した作品を読み込めませんでした");
    }
    if (completed.error()) {
      return data.toAppError(completed.error(), "保存した作品を読み込めませんでした");
    }
    return null;
  };

  return (
    <AppPage title="保存した作品">
      <View style={screen()}>
        <Tabs
          label="保存した作品"
          value={tab()}
          onChange={(v) => tab.set(v as "some" | "all")}
          options={[
            { value: "some", label: "一部を保存" },
            { value: "all", label: "全話を保存" },
          ]}
        />
        <If when={error() !== null}>
          <EmptyState
            icon={WarningCircle}
            title={error()?.title ?? "エラーが発生しました"}
            description={error()?.message ?? ""}
            action={
              <Button
                label="再試行"
                variant="outline"
                onPress={() => {
                  partial.refetch();
                  completed.refetch();
                }}
              />
            }
          />
        </If>
        <If when={error() === null && tab() === "some"}>
          <If when={partial() === undefined && partial.loading()}>
            <View style={middle}>
              <Loading />
            </View>
          </If>
          <If when={partial() !== undefined && rows().length === 0}>
            <EmptyState icon={DownloadSimple} title="一部だけ保存した作品はありません" />
          </If>
          <If when={rows().length > 0}>
            <List
              each={rows()}
              keyExtractor={(item: Row) =>
                item.kind === "partial"
                  ? downloadKey(item.s.source, item.s.workId)
                  : downloadKey(item.d.source, item.d.workId)
              }
              estimatedItemSize={96}
              style={flex1}
              contentStyle={{ paddingBottom: insets().bottom + space.xl }}
            >
              {(item: () => Row) => <DownloadRow item={item} />}
            </List>
          </If>
        </If>
        <If when={error() === null && tab() === "all"}>
          <If when={completed() === undefined && completed.loading()}>
            <View style={middle}>
              <Loading />
            </View>
          </If>
          <If when={completed() !== undefined && (completed()?.length ?? 0) === 0}>
            <EmptyState icon={DownloadSimple} title="全話を保存した作品はありません" />
          </If>
          <If when={(completed()?.length ?? 0) > 0}>
            <List
              each={completed() ?? []}
              keyExtractor={(s: data.DownloadSummary) => `${s.source}:${s.workId}`}
              estimatedItemSize={92}
              style={flex1}
              contentStyle={{ paddingBottom: insets().bottom + space.xl }}
            >
              {(s: () => data.DownloadSummary) => <NovelTile novel={s().novel} place="downloads" />}
            </List>
          </If>
        </If>
      </View>
    </AppPage>
  );
}
