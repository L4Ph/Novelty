import { announce, computed, Scroll, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { confirmAction, showAlert, showError } from "../ui/Dialog";
import { ListItem } from "../ui/ListItem";
import { Loading } from "../ui/Loading";
import { ListGroup, Surface } from "../ui/Surface";
import { color, divider, row, screen, space, type } from "../ui/theme";
import {
  bootstrap,
  downloadsRevision,
  historyRevision,
  invalidateLibrary,
  libraryRevision,
  nav,
  setBlocking,
  toast,
} from "../store";

function backupName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `novelty_backup_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_v20.db`;
}

function Stat(props: { label: string; value: string }) {
  return (
    <View
      style={{
        ...row,
        ...divider(),
        justifyContent: "space-between",
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
      }}
    >
      <Text style={{ ...type.body, color: color.fg() }}>{props.label}</Text>
      <Text style={{ ...type.body, color: color.mutedFg() }}>{props.value}</Text>
    </View>
  );
}

export function StoragePage() {
  const info = computed(async () => {
    libraryRevision();
    historyRevision();
    downloadsRevision();
    return await data.stats();
  });

  const exportDatabase = async () => {
    setBlocking("データベースをエクスポートしています…");
    try {
      const saved = await data.backupExport(backupName());
      setBlocking(null);
      if (saved === null || saved === undefined) {
        toast("エクスポートをキャンセルしました");
        return;
      }
      announce("エクスポートが完了しました");
      await showAlert(
        "データベースのエクスポートが完了しました",
        `バックアップファイルを保存しました:\n${saved}`,
      );
    } catch (e) {
      setBlocking(null);
      await showError(data.toAppError(e, "エクスポートに失敗しました"));
    }
  };

  const importDatabase = async () => {
    const ok = await confirmAction({
      title: "データベースを復元しますか?",
      description:
        "現在のすべてのデータが置き換えられます。\nこの操作は取り消せません。\n\n続行しますか?",
      confirmLabel: "復元する",
      destructive: true,
    });
    if (!ok) return;
    setBlocking("バックアップファイルを読み込んでいます…");
    try {
      const raw = await data.backupImportPick();
      const staged = JSON.parse(raw) as { cancelled: boolean; pendingPath?: string };
      if (staged.cancelled || !staged.pendingPath) {
        setBlocking(null);
        toast("インポートをキャンセルしました");
        return;
      }
      setBlocking("データベースをインポートしています…");
      await data.backupImportApply(staged.pendingPath);
      await bootstrap();
      invalidateLibrary();
      setBlocking(null);
      nav.setRoutes([{ name: "home" }]);
      announce("バックアップから復元しました");
      toast("バックアップから復元しました");
    } catch (e) {
      setBlocking(null);
      await showError(data.toAppError(e, "インポートに失敗しました"));
    }
  };

  const error = () =>
    info.error() ? data.toAppError(info.error(), "統計を読み込めませんでした") : null;

  return (
    <AppPage title="データとストレージ">
      <Scroll style={screen()}>
        <View style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 32px)" }}>
          <ListGroup title="データベースのバックアップ">
            <ListItem
              title="データベースをエクスポート"
              subtitle="すべてのデータをバックアップファイルに保存"
              icon="download"
              onPress={() => {
                void exportDatabase();
              }}
            />
            <ListItem
              title="データベースをインポート"
              subtitle="バックアップファイルからすべてのデータを復元"
              icon="refresh-cw"
              onPress={() => {
                void importDatabase();
              }}
            />
          </ListGroup>
          <Text
            style={{
              paddingHorizontal: space.lg,
              paddingTop: space.sm,
              ...type.footnote,
              color: color.mutedFg(),
            }}
          >
            ライブラリ、履歴、ダウンロード済みの小説が対象です
          </Text>
          <ListGroup title="ストレージ設定">
            <ListItem
              title="キャッシュを削除"
              subtitle="現在は利用できません"
              icon="trash-2"
              disabled
              onPress={() => undefined}
            />
          </ListGroup>
          <If when={info() === undefined && info.loading()}>
            <Loading compact />
          </If>
          <If when={error() !== null}>
            <Surface
              tone="destructive-subtle"
              style={{ marginHorizontal: space.lg, marginTop: space.xl }}
            >
              <Text style={{ ...type.footnote, color: color.destructive() }}>
                {error()?.message ?? ""}
              </Text>
            </Surface>
          </If>
          <If when={info() !== undefined && !error()}>
            <ListGroup title="統計">
              <Stat label="作品" value={`${info()?.novels ?? 0}`} />
              <Stat label="ライブラリ" value={`${info()?.library ?? 0}`} />
              <Stat label="履歴" value={`${info()?.history ?? 0}`} />
              <Stat label="保存済み本文" value={`${info()?.contents ?? 0}話`} />
              <Stat
                label="本文サイズ"
                value={`${((info()?.contentBytes ?? 0) / 1024).toFixed(1)} KB`}
              />
            </ListGroup>
          </If>
        </View>
      </Scroll>
    </AppPage>
  );
}
