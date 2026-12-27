import { AlertDialog } from "nsh/base";
import { computed, Scroll, Text, View } from "nsh";
import { Db } from "novelty-native";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { LinkRow, SectionHeader } from "../ui/LinkRow";
import { color, screen } from "../ui/theme";
import {
  bootstrap,
  downloadsRevision,
  historyRevision,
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
      const saved = await Db.backupExport(backupName());
      setBlocking(null);
      if (saved === null || saved === undefined) {
        toast("エクスポートをキャンセルしました");
        return;
      }
      await AlertDialog.show({
        title: "データベースのエクスポートが完了しました",
        description: `バックアップファイルを保存しました:\n${saved}`,
        actions: [{ label: "OK", role: "cancel", id: "ok" }],
      });
    } catch (e) {
      setBlocking(null);
      await AlertDialog.show({
        title: "エクスポートに失敗しました",
        description: String(e),
        actions: [{ label: "OK", role: "cancel", id: "ok" }],
      });
    }
  };

  const importDatabase = async () => {
    const confirm = await AlertDialog.show({
      title: "データベースを復元しますか?",
      description:
        "現在のすべてのデータが置き換えられます。\nこの操作は取り消せません。\n\n続行しますか?",
      actions: [
        { label: "キャンセル", role: "cancel", id: "cancel" },
        { label: "復元する", role: "destructive", id: "restore" },
      ],
    });
    if (confirm.action !== "restore") return;
    setBlocking("バックアップファイルを読み込んでいます…");
    try {
      const raw = await Db.backupImportPick();
      const staged = JSON.parse(raw) as { cancelled: boolean; pendingPath?: string };
      if (staged.cancelled || !staged.pendingPath) {
        setBlocking(null);
        toast("インポートをキャンセルしました");
        return;
      }
      setBlocking("データベースをインポートしています…");
      await Db.backupImportApply(staged.pendingPath);
      await bootstrap();
      setBlocking(null);
      nav.setRoutes([{ name: "home" }]);
      toast("バックアップから復元しました");
    } catch (e) {
      setBlocking(null);
      await AlertDialog.show({
        title: "インポートに失敗しました",
        description: String(e),
        actions: [{ label: "OK", role: "cancel", id: "ok" }],
      });
    }
  };

  return (
    <AppPage title="データとストレージ">
      <Scroll style={screen()}>
        <View style={{ paddingBottom: 32 }}>
          <SectionHeader title="データベースのバックアップ" />
          <Text
            style={{
              paddingHorizontal: 16,
              paddingBottom: 8,
              fontSize: 13,
              color: color.mutedFg(),
            }}
          >
            すべてのデータ(ライブラリ、履歴、ダウンロード済み小説)をバックアップ・復元します
          </Text>
          <LinkRow
            title="データベースをエクスポート"
            subtitle="すべてのデータをバックアップファイルに保存"
            onPress={() => {
              void exportDatabase();
            }}
          />
          <LinkRow
            title="データベースをインポート"
            subtitle="バックアップファイルからすべてのデータを復元"
            onPress={() => {
              void importDatabase();
            }}
          />
          <SectionHeader title="ストレージ設定" />
          <LinkRow
            title="キャッシュを削除"
            subtitle="一時ファイルとキャッシュを削除します"
            disabled
            onPress={() => undefined}
          />
          <SectionHeader title="統計" />
          <View style={{ gap: 6, paddingHorizontal: 16 }}>
            <Text style={{ fontSize: 14, color: color.fg() }}>{`作品: ${info()?.novels ?? 0}`}</Text>
            <Text style={{ fontSize: 14, color: color.fg() }}>{`ライブラリ: ${info()?.library ?? 0}`}</Text>
            <Text style={{ fontSize: 14, color: color.fg() }}>{`履歴: ${info()?.history ?? 0}`}</Text>
            <Text style={{ fontSize: 14, color: color.fg() }}>
              {`保存済み本文: ${info()?.contents ?? 0}話`}
            </Text>
            <Text style={{ fontSize: 12, color: color.mutedFg() }}>
              {`本文サイズ: ${((info()?.contentBytes ?? 0) / 1024).toFixed(1)} KB`}
            </Text>
          </View>
        </View>
      </Scroll>
    </AppPage>
  );
}
