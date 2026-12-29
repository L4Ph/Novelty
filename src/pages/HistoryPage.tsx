import { computed, List, View, type ViewStyle } from "nsh";
import {
  confirmAction,
  EmptyState,
  flex1,
  IconButton,
  screen,
  SectionHeader,
  Separator,
  showError,
  space,
  TabHeader,
} from "novelty-ui";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { historyWorks, removeFromHistory, resumeWork } from "../store";

type ItemRow = { kind: "item"; novel: data.Novel; first: boolean };
type Row = { kind: "header"; label: string } | ItemRow;

const styles = { action: { paddingRight: space.sm } satisfies ViewStyle };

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
    await showError(data.toAppError(e, "履歴から削除できませんでした"));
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
        {read().first ? null : <Separator />}
        <NovelTile
          novel={read().novel}
          place="history"
          note={`第${read().novel.lastEpisodeId ?? 1}話・${data.formatTimeHm(read().novel.viewedAt ?? 0)}`}
          onPress={() => resumeWork(read().novel, "history")}
          action={
            <View style={styles.action}>
              <IconButton
                icon="trash"
                label="履歴から削除"
                quiet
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
  const rows = computed(() => {
    const now = new Date();
    const map = new Map<string, { label: string; items: data.Novel[]; newest: number }>();
    for (const item of historyWorks()) {
      const viewedAt = item.viewedAt ?? 0;
      const label = data.historyDateLabel(viewedAt, now);
      const existing = map.get(label);
      if (existing) existing.items.push(item);
      else map.set(label, { label, items: [item], newest: viewedAt });
    }
    const groups = Array.from(map.values());
    for (const g of groups) g.items.sort((a, b) => (b.viewedAt ?? 0) - (a.viewedAt ?? 0));
    groups.sort((a, b) => b.newest - a.newest);
    return groups.flatMap((g): Row[] => [
      { kind: "header", label: g.label },
      ...g.items.map((novel, i): Row => ({ kind: "item", novel, first: i === 0 })),
    ]);
  });

  return (
    <View style={screen()}>
      <TabHeader title="履歴" />
      <If when={rows().length === 0}>
        <EmptyState
          icon="clockCounterClockwise"
          title="履歴はまだありません"
          description="読んだ作品がここに表示されます。"
        />
      </If>
      <If when={rows().length > 0}>
        <List
          each={rows()}
          keyExtractor={(item: Row) =>
            item.kind === "header"
              ? `header:${item.label}`
              : `${item.novel.source}:${item.novel.workId}`
          }
          estimatedItemSize={92}
          style={flex1}
          contentStyle={{ paddingBottom: space.md }}
        >
          {(item: () => Row) => <HistoryRow item={item} />}
        </List>
      </If>
    </View>
  );
}
