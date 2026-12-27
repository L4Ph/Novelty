import { computed, List, signal, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { ProgressBar } from "../ui/ProgressBar";
import { RowButton } from "../ui/RowButton";
import { Segmented } from "../ui/Segmented";
import { color, divider, flex1, row, screen, space, type } from "../ui/theme";
import {
  activeDownloads,
  downloadKey,
  downloadsRevision,
  failedDownloads,
  nav,
  type DownloadState,
} from "../store";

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
        <View>
          <NovelTile
            novel={summary().novel}
            onPress={() =>
              nav.push({
                name: "detail",
                source: summary().source,
                workId: summary().workId,
                title: summary().novel.title ?? "",
              })
            }
          />
          <View style={{ gap: space.xs, paddingHorizontal: space.lg, paddingBottom: space.md }}>
            <ProgressBar
              value={
                summary().totalEpisodes > 0
                  ? (summary().successCount / summary().totalEpisodes) * 100
                  : 0
              }
              label="ダウンロード進捗"
            />
            <Text style={{ ...type.caption, color: color.mutedFg() }}>
              {`${summary().successCount} / ${summary().totalEpisodes} 話`}
            </Text>
          </View>
        </View>
      </If>
      <If when={current().kind !== "partial"}>
        <View style={divider()}>
          <RowButton
            onPress={() =>
              nav.push({
                name: "detail",
                source: state().source,
                workId: state().workId,
                title: state().title,
              })
            }
            accessibilityLabel={state().title}
            style={{
              gap: space.xs,
              minHeight: 64,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            }}
          >
            <>
              <Text style={{ ...type.bodyStrong, color: color.fg() }}>{state().title}</Text>
              <View style={{ gap: space.xs }}>
                <ProgressBar
                  value={state().total > 0 ? (state().current / state().total) * 100 : 0}
                  label="ダウンロード進捗"
                />
                <Text style={{ ...type.caption, color: color.mutedFg() }}>
                  {`${state().current} / ${state().total} 話`}
                </Text>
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
        <View
          style={[
            { ...row, gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
            divider(),
          ]}
        >
          <View style={flex1}>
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
            >
              {(item: () => Row) => <DownloadRow item={item} />}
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
              estimatedItemSize={86}
              style={flex1}
            >
              {(s: () => data.DownloadSummary) => (
                <NovelTile
                  novel={s().novel}
                  onPress={() =>
                    nav.push({
                      name: "detail",
                      source: s().source,
                      workId: s().workId,
                      title: s().novel.title ?? "",
                    })
                  }
                />
              )}
            </List>
          </If>
        </If>
      </View>
    </AppPage>
  );
}
