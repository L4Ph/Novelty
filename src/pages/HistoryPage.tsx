import { computed } from "nsh";
import {
  confirmAction,
  EmptyState,
  Entries,
  screen,
  SectionHeader,
  showError,
  TabHeader,
  View,
} from "novelty-ui";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { historyWorks, removeFromHistory, resumeWork } from "../store";

type Read = { kind: "read"; novel: data.Novel };
type Item = { kind: "day"; label: string } | Read;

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

function HistoryEntry(props: { item: () => Item }) {
  const day = () => {
    const item = props.item();
    return item.kind === "day" ? item.label : null;
  };
  const novel = () => (props.item() as Read).novel;
  return (
    <View>
      <If when={day() !== null}>
        <SectionHeader title={day() ?? ""} />
      </If>
      <If when={day() === null}>
        <NovelTile
          novel={novel()}
          place="history"
          about={`第${novel().lastEpisodeId ?? 1}話`}
          onPress={() => resumeWork(novel(), "history")}
          menu={[
            {
              label: "履歴から削除",
              destructive: true,
              onSelect: () => {
                void confirmDelete(novel());
              },
            },
          ]}
        />
      </If>
    </View>
  );
}

export function HistoryPage() {
  const items = computed(() => {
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
    return groups.flatMap((g): Item[] => [
      { kind: "day", label: g.label },
      ...g.items.map((novel): Item => ({ kind: "read", novel })),
    ]);
  });

  return (
    <View style={screen()}>
      <TabHeader title="履歴" />
      <If when={items().length === 0}>
        <EmptyState
          icon="clockCounterClockwise"
          title="履歴はまだありません"
          description="読んだ作品がここに表示されます。"
        />
      </If>
      <If when={items().length > 0}>
        <Entries
          above="tabs"
          each={items()}
          keyOf={(item) =>
            item.kind === "day" ? `day:${item.label}` : `${item.novel.source}:${item.novel.workId}`
          }
        >
          {(item) => <HistoryEntry item={item} />}
        </Entries>
      </If>
    </View>
  );
}
