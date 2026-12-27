import { AlertDialog,  Collapsible,  Menu,  MenuItem,  MenuSeparator } from "nsh/base";
import { computed, signal, Text, View , List } from "nsh";
import * as data from "../data";
import { NovelTile } from "../components/NovelTile";
import { Button, IconButton } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Loading } from "../ui/Loading";
import { menuItemStyle, popupStyle } from "../ui/popup";
import { Segmented } from "../ui/Segmented";
import { SelectField } from "../ui/SelectField";
import { SwitchRow } from "../ui/SwitchRow";
import { alpha, color, divider, flex1, row, screen } from "../ui/theme";
import {
  invalidateLibrary,
  libraryRevision,
  nav,
  removeNovelFromLibrary,
  toast,
} from "../store";

async function confirmRemove(novel: data.Novel, deleteDownloads: boolean) {
  const title = novel.title ?? novel.workId;
  const result = await AlertDialog.show({
    title: "ライブラリから削除",
    description: deleteDownloads
      ? `「${title}」をライブラリから削除し、ダウンロード済みの本文も削除します。`
      : `「${title}」をライブラリから削除します。ダウンロード済みの本文は残ります。`,
    actions: [
      { label: "キャンセル", role: "cancel", id: "cancel" },
      {
        label: deleteDownloads ? "削除" : "ライブラリから削除",
        role: deleteDownloads ? "destructive" : "default",
        id: "remove",
      },
    ],
  });
  if (result.action !== "remove") return;
  try {
    await removeNovelFromLibrary(novel.source, novel.workId, deleteDownloads);
    toast("ライブラリから削除しました");
  } catch (e) {
    toast(`ライブラリから削除できませんでした: ${e}`);
  }
}

function NovelActions(props: { novel: data.Novel }) {
  const open = signal(false);
  return (
    <Menu
      open={open()}
      onOpenChange={({ open: next }) => open.set(next)}
      popupStyle={popupStyle()}
      backdropStyle={{ backgroundColor: "rgba(0, 0, 0, 0.4)" }}
      trigger={
        <View style={{ paddingRight: 8 }}>
          <IconButton
            icon="more-horizontal"
            label="その他の操作"
            onPress={() => open.set(true)}
          />
        </View>
      }
    >
      <MenuItem
        style={menuItemStyle()}
        onSelect={() => {
          open.set(false);
          void confirmRemove(props.novel, false);
        }}
      >
        <Text style={{ fontSize: 14, color: color.fg() }}>ライブラリから削除</Text>
      </MenuItem>
      <MenuSeparator style={{ marginVertical: 4, height: 1, backgroundColor: color.border() }} />
      <MenuItem
        style={menuItemStyle()}
        onSelect={() => {
          open.set(false);
          void confirmRemove(props.novel, true);
        }}
      >
        <Text style={{ fontSize: 14, color: color.destructive() }}>ダウンロードも削除</Text>
      </MenuItem>
    </Menu>
  );
}

export function LibraryPage() {
  const sourceFilter = signal("");
  const onlyOngoing = signal(false);
  const genreId = signal("");
  const filterOpen = signal(false);

  const result = computed(async () => {
    libraryRevision();
    const src = sourceFilter();
    const ongoing = onlyOngoing();
    const genre = genreId();
    const all = await data.library();
    const filtered = all.filter((n) => {
      if (src !== "" && n.source !== src) return false;
      if (ongoing && n.end !== 1) return false;
      if (genre !== "" && n.genreId !== genre) return false;
      return true;
    });
    return { all, filtered };
  });

  const genres = computed(() => data.GENRES[(sourceFilter() || "narou") as data.Source]);

  const setSource = (value: string) => {
    sourceFilter.set(value);
    genreId.set("");
  };

  const view = () => result() ?? { all: [], filtered: [] };

  return (
    <View style={screen()}>
      <View style={[{ ...row, gap: 8, paddingHorizontal: 12, paddingVertical: 8 }, divider()]}>
        <View style={flex1}>
          <Segmented
            label="サイトで絞り込み"
            value={sourceFilter()}
            onChange={setSource}
            options={[
              { value: "", label: "すべて" },
              { value: "narou", label: "なろう" },
              { value: "kakuyomu", label: "カクヨム" },
            ]}
          />
        </View>
        <IconButton
          icon="search"
          label="検索"
          onPress={() => nav.push({ name: "search", query: { source: "narou" } })}
        />
        <IconButton
          icon="sliders-horizontal"
          label="絞り込み"
          variant={filterOpen() ? "secondary" : "ghost"}
          onPress={() => filterOpen.set(!filterOpen())}
        />
      </View>
      <Collapsible
        open={filterOpen()}
        reveal
        content={
          <View
            style={{
              gap: 8,
              paddingBottom: 12,
              backgroundColor: color.card(),
              ...divider(),
            }}
          >
            <SwitchRow
              title="連載中のみ"
              checked={onlyOngoing()}
              onChange={(checked) => onlyOngoing.set(checked)}
            />
            <View style={{ paddingHorizontal: 16 }}>
              <SelectField
                label="ジャンル"
                value={genreId()}
                onChange={(value) => genreId.set(value)}
                items={[
                  { value: "", title: "指定なし" },
                  ...genres().map((g) => ({ value: g.id, title: g.name })),
                ]}
              />
            </View>
            <View style={{ ...row, justifyContent: "flex-end", gap: 8, paddingHorizontal: 16 }}>
              <Button
                label="リセット"
                variant="outline"
                size="sm"
                onPress={() => {
                  onlyOngoing.set(false);
                  genreId.set("");
                }}
              />
              <Button label="適用" size="sm" onPress={() => filterOpen.set(false)} />
            </View>
          </View>
        }
      >
        <View />
      </Collapsible>
      {result() === undefined && result.loading() ? (
        <Loading />
      ) : result.error() ? (
        <EmptyState
          icon="circle-alert"
          title="ライブラリを読み込めませんでした"
          description={String(result.error())}
        />
      ) : view().filtered.length === 0 ? (
        <EmptyState
          icon="library"
          title={
            view().all.length === 0 ? "ライブラリに小説がありません" : "条件に一致する小説がありません"
          }
          description={
            view().all.length === 0
              ? "「見つける」から作品を追加してください。"
              : "絞り込み条件を変えてください。"
          }
        />
      ) : (
        <List
          each={view().filtered}
          keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
          estimatedItemSize={86}
          style={{ flex: 1 }}
        >
          {(n: () => data.Novel) => (
            <NovelTile
              novel={n()}
              onPress={() =>
                nav.push({
                  name: "detail",
                  source: n().source,
                  workId: n().workId,
                  title: n().title ?? "",
                })
              }
              action={<NovelActions novel={n()} />}
            />
          )}
        </List>
      )}
    </View>
  );
}
