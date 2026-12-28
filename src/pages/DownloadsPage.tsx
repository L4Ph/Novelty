import { computed, List, safeAreaInsets, signal, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { ProgressBar } from "../ui/ProgressBar";
import { RowButton } from "../ui/RowButton";
import { Segmented } from "../ui/Segmented";
import { cardRow, color, flex1, screen, space, type } from "../ui/theme";
import {
  activeDownloads,
  downloadKey,
  downloadsRevision,
  failedDownloads,
  openWork,
  titleKey,
  type DownloadState,
} from "../store";

type Row =
  | { kind: "active"; d: DownloadState }
  | { kind: "failed"; d: DownloadState }
  | { kind: "partial"; s: data.DownloadSummary };

function DownloadRow(props: { item: () => Row; first: boolean; last: boolean }) {
  const current = () => props.item();
  const state = () => (current() as { kind: "active" | "failed"; d: DownloadState }).d;
  const summary = () => (current() as { kind: "partial"; s: data.DownloadSummary }).s;
  return (
    <View>
      <If when={current().kind === "partial"}>
        <NovelTile
          novel={summary().novel}
          place="downloads"
          first={props.first}
          last={props.last}
          note={`${summary().successCount} / ${summary().totalEpisodes} 話`}
        >
          <ProgressBar
            value={
              summary().totalEpisodes > 0
                ? (summary().successCount / summary().totalEpisodes) * 100
                : 0
            }
            label="ダウンロード進捗"
          />
        </NovelTile>
      </If>
      <If when={current().kind !== "partial"}>
        <View style={cardRow(props.first, props.last)}>
          <RowButton
            onPress={() => openWork(state(), "downloads")}
            accessibilityLabel={state().title}
            style={{
              gap: space.xs,
              minHeight: 64,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            }}
          >
            <>
              <Text
                testID={titleKey(state(), "downloads")}
                sharedBounds={titleKey(state(), "downloads")}
                style={{ ...type.bodyStrong, color: color.fg() }}
              >
                {state().title}
              </Text>
              <View style={{ gap: space.xs }}>
                <Text style={{ ...type.footnote, color: color.mutedFg() }}>
                  {`${state().current} / ${state().total} 話`}
                </Text>
                <ProgressBar
                  value={state().total > 0 ? (state().current / state().total) * 100 : 0}
                  label="ダウンロード進捗"
                />
                {state().error ? (
                  <Text
                    role="alert"
                    accessibilityLiveRegion="assertive"
                    style={{ ...type.caption, color: color.destructive() }}
                  >
                    {state().error}
                  </Text>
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
  const tab = signal<"downloading" | "completed">("downloading");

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
      return data.toAppError(partial.error(), "ダウンロード一覧を読み込めませんでした");
    }
    if (completed.error()) {
      return data.toAppError(completed.error(), "ダウンロード一覧を読み込めませんでした");
    }
    return null;
  };

  return (
    <AppPage title="ダウンロード">
      <View style={screen()}>
        <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
          <Segmented
            label="ダウンロード一覧"
            value={tab()}
            onChange={(v) => tab.set(v as "downloading" | "completed")}
            options={[
              { value: "downloading", label: "ダウンロード中" },
              { value: "completed", label: "完了" },
            ]}
          />
        </View>
        <If when={error() !== null}>
          <EmptyState
            icon="circle-alert"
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
        <If when={error() === null && tab() === "downloading"}>
          <If when={partial() === undefined && partial.loading()}>
            <View style={{ ...flex1, justifyContent: "center" }}>
              <Loading />
            </View>
          </If>
          <If when={partial() !== undefined && rows().length === 0}>
            <EmptyState icon="download" title="ダウンロード中の小説はありません" />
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
              contentStyle={{ paddingTop: space.sm, paddingBottom: insets().bottom + space.xl }}
            >
              {(item: () => Row, i: () => number) => (
                <DownloadRow item={item} first={i() === 0} last={i() === rows().length - 1} />
              )}
            </List>
          </If>
        </If>
        <If when={error() === null && tab() === "completed"}>
          <If when={completed() === undefined && completed.loading()}>
            <View style={{ ...flex1, justifyContent: "center" }}>
              <Loading />
            </View>
          </If>
          <If when={completed() !== undefined && (completed()?.length ?? 0) === 0}>
            <EmptyState icon="download" title="完了したダウンロードはありません" />
          </If>
          <If when={(completed()?.length ?? 0) > 0}>
            <List
              each={completed() ?? []}
              keyExtractor={(s: data.DownloadSummary) => `${s.source}:${s.workId}`}
              estimatedItemSize={92}
              style={flex1}
              contentStyle={{ paddingTop: space.sm, paddingBottom: insets().bottom + space.xl }}
            >
              {(s: () => data.DownloadSummary, i: () => number) => (
                <NovelTile
                  novel={s().novel}
                  place="downloads"
                  first={i() === 0}
                  last={i() === (completed()?.length ?? 0) - 1}
                />
              )}
            </List>
          </If>
        </If>
      </View>
    </AppPage>
  );
}
