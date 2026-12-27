import { computed, List, signal, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { ProgressBar } from "../ui/ProgressBar";
import { Segmented } from "../ui/Segmented";
import { color, divider, flex1, radius, row, screen } from "../ui/theme";
import {
  activeDownloads,
  downloadKey,
  downloadsRevision,
  nav,
} from "../store";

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

  const rows = () => {
    const out: (
      | { kind: "active"; d: NonNullable<ReturnType<typeof activeDownloads>[number]> }
      | { kind: "partial"; s: data.DownloadSummary }
    )[] = [];
    for (const d of active()) out.push({ kind: "active", d });
    const activeKeys = new Set(active().map((d) => downloadKey(d.source, d.workId)));
    for (const s of partial() ?? []) {
      if (!activeKeys.has(downloadKey(s.source, s.workId))) out.push({ kind: "partial", s });
    }
    return out;
  };

  return (
    <AppPage title="ダウンロード">
      <View style={screen()}>
        <View style={[{ ...row, gap: 8, paddingHorizontal: 12, paddingVertical: 8 }, divider()]}>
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
        {tab() === "downloading" ? (
          partial() === undefined && partial.loading() ? (
            <View style={{ flex: 1, justifyContent: "center" }}>
              <Loading />
            </View>
          ) : rows().length === 0 ? (
            <EmptyState icon="download" title="ダウンロード中の小説はありません" />
          ) : (
            <List
              each={rows()}
              keyExtractor={(item) =>
                item.kind === "active"
                  ? downloadKey(item.d.source, item.d.workId)
                  : `${item.s.source}:${item.s.workId}`
              }
              estimatedItemSize={96}
              style={flex1}
            >
              {(item) =>
                item().kind === "active" ? (
                  (() => {
                    const d = (item() as { kind: "active"; d: ReturnType<typeof activeDownloads>[number] }).d;
                    return (
                      <View
                        style={{
                          gap: 6,
                          paddingHorizontal: 16,
                          paddingVertical: 12,
                          ...divider(),
                        }}
                      >
                        <Text
                          role="button"
                          onPress={() =>
                            nav.push({
                              name: "detail",
                              source: d.source,
                              workId: d.workId,
                              title: d.title,
                            })
                          }
                          style={{ fontSize: 16, fontWeight: 600, color: color.fg() }}
                        >
                          {d.title}
                        </Text>
                        <ProgressBar
                          value={d.total > 0 ? (d.current / d.total) * 100 : 0}
                          label="ダウンロード進捗"
                        />
                        <Text style={{ fontSize: 12, color: color.mutedFg() }}>
                          {`${d.current} / ${d.total} 話`}
                        </Text>
                      </View>
                    );
                  })()
                ) : (
                  (() => {
                    const s = (item() as { kind: "partial"; s: data.DownloadSummary }).s;
                    return (
                      <View>
                        <NovelTile
                          novel={s.novel}
                          onPress={() =>
                            nav.push({
                              name: "detail",
                              source: s.source,
                              workId: s.workId,
                              title: s.novel.title ?? "",
                            })
                          }
                        />
                        <View style={{ gap: 6, paddingHorizontal: 16, paddingBottom: 10 }}>
                          <ProgressBar
                            value={s.totalEpisodes > 0 ? (s.successCount / s.totalEpisodes) * 100 : 0}
                            label="ダウンロード進捗"
                          />
                          <Text style={{ fontSize: 12, color: color.mutedFg() }}>
                            {`${s.successCount} / ${s.totalEpisodes} 話`}
                          </Text>
                        </View>
                      </View>
                    );
                  })()
                )
              }
            </List>
          )
        ) : completed() === undefined && completed.loading() ? (
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Loading />
          </View>
        ) : (completed()?.length ?? 0) === 0 ? (
          <EmptyState icon="download" title="完了したダウンロードはありません" />
        ) : (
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
        )}
      </View>
    </AppPage>
  );
}
