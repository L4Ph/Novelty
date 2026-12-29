import { computed, List, View, type ViewStyle } from "nsh";
import { ClockCounterClockwise, Trash, WarningCircle } from "nsh-icon-phosphor";
import { Shelf } from "novelty-native";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { TabHeader } from "../components/PageHeader";
import { Button, IconButton } from "../ui/Button";
import { confirmAction, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { SectionHeader } from "../ui/Rows";
import { flex1, middle, screen, space } from "../ui/theme";
import { follow, removeFromHistory, resumeWork } from "../store";

type ItemRow = { kind: "item"; novel: data.Novel; first: boolean; last: boolean };
type Row = { kind: "header"; label: string } | ItemRow;

const styles = { action: { paddingRight: space.sm } as ViewStyle };

async function confirmDelete(novel: data.Novel) {
  const ok = await confirmAction({
    title: "履歴から削除",
    description: `「${novel.title ?? novel.workId}」を履歴から削除します。`,
    confirmLabel: "削除",
    destructive: true,
  });
  if (!ok) return;
  try {
    await removeFromHistory(novel);
  } catch (e) {
    await showError(data.toAppError(e, "履歴を削除できませんでした"));
  }
}

function HistoryRow(props: { item: () => Row }) {
  const current = () => props.item();
  const read = () => current() as ItemRow;
  return (
    <View>
      <If when={current().kind === "header"}>
        <SectionHeader title={(current() as { kind: "header"; label: string }).label} />
      </If>
      <If when={current().kind === "item"}>
        <NovelTile
          novel={read().novel}
          place="history"
          note={`第${read().novel.lastEpisodeId ?? 1}話・${data.formatTimeHm(read().novel.viewedAt ?? 0)}`}
          onPress={() => resumeWork(read().novel, "history")}
          action={
            <View style={styles.action}>
              <IconButton
                icon={Trash}
                label="履歴から削除"
                onPress={() => {
                  void confirmDelete(read().novel);
                }}
              />
            </View>
          }
        />
      </If>
    </View>
  );
}

export function HistoryPage() {
  const rows = computed(async () => {
    follow("history");
    const items = await Shelf.history();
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
      for (const [i, novel] of g.items.entries()) {
        out.push({ kind: "item", novel, first: i === 0, last: i === g.items.length - 1 });
      }
    }
    return out;
  });

  const error = () =>
    rows.error() ? data.toAppError(rows.error(), "履歴を読み込めませんでした") : null;

  return (
    <View style={screen()}>
      <TabHeader title="履歴" />
      <If when={rows() === undefined && rows.loading()}>
        <View style={middle}>
          <Loading />
        </View>
      </If>
      <If when={error() !== null}>
        <EmptyState
          icon={WarningCircle}
          title={error()?.title ?? "エラーが発生しました"}
          description={error()?.message ?? ""}
          action={<Button label="再試行" variant="outline" onPress={() => rows.refetch()} />}
        />
      </If>
      <If when={rows() !== undefined && !error() && (rows() ?? []).length === 0}>
        <EmptyState
          icon={ClockCounterClockwise}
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
          estimatedItemSize={92}
          style={flex1}
          contentStyle={{ paddingBottom: space.lg }}
        >
          {(item: () => Row) => <HistoryRow item={item} />}
        </List>
      </If>
    </View>
  );
}
