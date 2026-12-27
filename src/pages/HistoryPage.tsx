import { computed, List, Text, View } from "nsh";
import * as data from "../data";
import { Button, IconButton } from "../ui/Button";
import { RowButton } from "../ui/RowButton";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { color, divider, flex1, row as rowStyle, space, type } from "../ui/theme";
import { deleteHistoryEntry, historyRevision, nav } from "../store";

type Row = { kind: "header"; label: string } | { kind: "item"; novel: data.Novel };

async function confirmDelete(novel: data.Novel) {
  const ok = await confirmAction({
    title: "履歴から削除",
    description: `「${novel.title ?? novel.workId}」の閲覧履歴を削除します。`,
    confirmLabel: "削除",
    destructive: true,
  });
  if (!ok) return;
  try {
    await deleteHistoryEntry(novel.source, novel.workId);
  } catch (e) {
    await showError(data.toAppError(e, "履歴を削除できませんでした"));
  }
}

function HistoryRow(props: { item: () => Row }) {
  const current = () => props.item();
  const novel = () => (current() as { kind: "item"; novel: data.Novel }).novel;
  return (
    <View>
      <If when={current().kind === "header"}>
        <View
          style={{
            backgroundColor: color.bg(),
            paddingHorizontal: space.lg,
            paddingBottom: space.xs,
            paddingTop: space.lg,
          }}
        >
          <Text
            role="header"
            accessibilityLevel={2}
            style={{ ...type.footnote, fontWeight: 600, color: color.mutedFg() }}
          >
            {(current() as { kind: "header"; label: string }).label}
          </Text>
        </View>
      </If>
      <If when={current().kind === "item"}>
        <View style={[{ ...rowStyle, backgroundColor: color.bg() }, divider()]}>
          <RowButton
            onPress={() => openNovel(novel())}
            accessibilityLabel={`${novel().title ?? "タイトルなし"}。第${novel().lastEpisodeId ?? 1}話`}
            style={{
              ...flex1,
              gap: space.xs,
              minHeight: 56,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            }}
          >
            <>
              <Text
                style={{
                  ...type.bodyStrong,
                  color: color.fg(),
                  numberOfLines: 2,
                }}
              >
                {novel().title ?? "タイトルなし"}
              </Text>
              <Text style={{ ...type.caption, color: color.mutedFg() }}>
                {`第${novel().lastEpisodeId ?? 1}話 ・ ${data.formatTimeHm(novel().viewedAt ?? 0)}`}
              </Text>
            </>
          </RowButton>
          <View style={{ paddingRight: space.sm }}>
            <IconButton
              icon="trash-2"
              label="履歴から削除"
              onPress={() => {
                void confirmDelete(novel());
              }}
            />
          </View>
        </View>
      </If>
    </View>
  );
}

function openNovel(n: data.Novel) {
  nav.push({ name: "detail", source: n.source, workId: n.workId, title: n.title ?? "" });
  const last = n.lastEpisodeId;
  if (last !== null && last !== undefined && last > 0) {
    nav.push({ name: "reader", source: n.source, workId: n.workId, episode: last });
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

  const error = () =>
    rows.error() ? data.toAppError(rows.error(), "履歴を読み込めませんでした") : null;

  return (
    <View style={{ flex: 1 }}>
      <If when={rows() === undefined && rows.loading()}>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <Loading />
        </View>
      </If>
      <If when={error() !== null}>
        <EmptyState
          icon="circle-alert"
          title={error()?.title ?? "エラーが発生しました"}
          description={error()?.message ?? ""}
          action={<Button label="再試行" variant="outline" onPress={() => rows.refetch()} />}
        />
      </If>
      <If when={rows() !== undefined && !error() && (rows() ?? []).length === 0}>
        <EmptyState
          icon="history"
          title="履歴がありません"
          description="作品を読むとここに表示されます。"
        />
      </If>
      <If when={(rows() ?? []).length > 0}>
        <List
          each={rows() ?? []}
          keyExtractor={(item: Row) =>
            item.kind === "header"
              ? `header:${item.label}`
              : `${item.novel.source}:${item.novel.workId}`
          }
          estimatedItemSize={72}
          style={{ flex: 1 }}
        >
          {(item: () => Row) => <HistoryRow item={item} />}
        </List>
      </If>
    </View>
  );
}
