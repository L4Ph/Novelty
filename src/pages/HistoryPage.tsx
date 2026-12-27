import { AlertDialog} from "nsh/base";
import { computed, Text, View , List } from "nsh";
import * as data from "../data";
import { IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { color, divider, flex1, focusRing, row as rowStyle, rowPress } from "../ui/theme";
import { deleteHistoryEntry, historyRevision, nav, toast } from "../store";

type Row = { kind: "header"; label: string } | { kind: "item"; novel: data.Novel };

async function confirmDelete(novel: data.Novel) {
  const result = await AlertDialog.show({
    title: "履歴から削除",
    description: `「${novel.title ?? novel.workId}」の閲覧履歴を削除します。`,
    actions: [
      { label: "キャンセル", role: "cancel", id: "cancel" },
      { label: "削除", role: "destructive", id: "delete" },
    ],
  });
  if (result.action !== "delete") return;
  try {
    await deleteHistoryEntry(novel.source, novel.workId);
  } catch (e) {
    toast(`履歴を削除できませんでした: ${e}`);
  }
}

export function HistoryPage() {
  const rows = computed(async () => {
    historyRevision();
    const items = await data.history();
    const now = new Date();
    const map = new Map<string, { label: string; items: data.Novel[]; newest: number }>();
    for (const item of items) {
      const viewedAt = item.viewedAt ?? 0;
      const label = data.historyDateLabel(viewedAt, now);
      const existing = map.get(label);
      if (existing) existing.items.push(item);
      else map.set(label, { label, items: [item], newest: viewedAt });
    }
    const groups = Array.from(map.values());
    for (const g of groups) g.items.sort((a, b) => (b.viewedAt ?? 0) - (a.viewedAt ?? 0));
    groups.sort((a, b) => b.newest - a.newest);
    const out: Row[] = [];
    for (const g of groups) {
      out.push({ kind: "header", label: g.label });
      for (const novel of g.items) out.push({ kind: "item", novel });
    }
    return out;
  });

  const open = (n: data.Novel) => {
    nav.push({ name: "detail", source: n.source, workId: n.workId, title: n.title ?? "" });
    const last = n.lastEpisodeId;
    if (last !== null && last !== undefined && last > 0) {
      nav.push({ name: "reader", source: n.source, workId: n.workId, episode: last });
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <If when={rows() === undefined && rows.loading()}>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <Loading />
        </View>
      </If>
      <If when={rows.error()}>
        <EmptyState
          icon="circle-alert"
          title="履歴を読み込めませんでした"
          description={String(rows.error() ?? "")}
        />
      </If>
      <If when={rows() !== undefined && !rows.error() && (rows() ?? []).length === 0}>
        <EmptyState
          icon="history"
          title="履歴がありません"
          description="作品を読むとここに表示されます。"
        />
      </If>
      <If when={(rows() ?? []).length > 0}>
        <List
          each={rows() ?? []}
          keyExtractor={(row: Row) =>
            row.kind === "header" ? `header:${row.label}` : `${row.novel.source}:${row.novel.workId}`
          }
          estimatedItemSize={72}
          style={{ flex: 1 }}
        >
          {(item: () => Row) =>
            item().kind === "header" ? (
              <View
                style={{
                  backgroundColor: color.bg(),
                  paddingHorizontal: 16,
                  paddingBottom: 4,
                  paddingTop: 16,
                }}
              >
                <Text role="header" style={{ fontSize: 12, fontWeight: 700, color: color.mutedFg() }}>
                  {(item() as { kind: "header"; label: string }).label}
                </Text>
              </View>
            ) : (
              (() => {
                const novel = (item() as { kind: "item"; novel: data.Novel }).novel;
                return (
                  <View style={[{ ...rowStyle, backgroundColor: color.bg() }, divider()]}>
                    <View
                      role="button"
                      onPress={() => open(novel)}
                      style={{ ...flex1, gap: 4, paddingHorizontal: 16, paddingVertical: 12 }}
                      activeStyle={rowPress()}
                      hoverStyle={rowPress()}
                      focusVisibleStyle={focusRing()}
                    >
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: 600,
                          color: color.fg(),
                          numberOfLines: 2,
                        }}
                      >
                        {novel.title ?? "タイトルなし"}
                      </Text>
                      <Text style={{ fontSize: 12, color: color.mutedFg() }}>
                        {`第${novel.lastEpisodeId ?? 1}章 ・ ${data.formatTimeHm(novel.viewedAt ?? 0)}`}
                      </Text>
                    </View>
                    <View style={{ paddingRight: 8 }}>
                      <IconButton
                        icon="trash-2"
                        label="履歴から削除"
                        onPress={() => {
                          void confirmDelete(novel);
                        }}
                      />
                    </View>
                  </View>
                );
              })()
            )
          }
        </List>
      </If>
    </View>
  );
}
