import { AlertDialog } from "nsh/base";
import { Clipboard, Scroll, Text, View } from "nsh";
import { Db } from "novelty-native";
import { Button } from "../ui/Button";
import { color, flex1, radius } from "../ui/theme";
import { setBlocking, toast } from "../store";

function backupName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `novelty_backup_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_v20.db`;
}

export function RecoveryPage(props: { report: string; onRetry: () => void }) {
  const exportDirect = async () => {
    setBlocking("データベースをエクスポートしています…");
    try {
      const saved = await Db.backupExportDirect(backupName());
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

  const copyReportPath = () => {
    const path = Db.errorReportPath();
    if (!path) {
      toast("エラーレポートが見つかりませんでした");
      return;
    }
    Clipboard.writeText(path)
      .then(() => toast("エラーレポートのパスをコピーしました"))
      .catch((e) => toast(`エラーレポートのパスのコピーに失敗しました: ${e}`));
  };

  return (
    <View
      style={{
        ...flex1,
        backgroundColor: color.bg(),
        paddingTop: "env(safe-area-inset-top)",
      }}
    >
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: color.border(),
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: 700, color: color.fg() }}>
          データベースの更新に失敗しました
        </Text>
      </View>
      <View style={{ ...flex1, padding: 24, gap: 12 }}>
        <Text style={{ fontSize: 16, fontWeight: 700, textAlign: "center", color: color.fg() }}>
          読書データの更新中に問題が発生しました。
        </Text>
        <Text style={{ fontSize: 13, textAlign: "center", color: color.mutedFg() }}>
          同じ問題が続く場合は、以下のボタンからエラーレポートを送付してください。
        </Text>
        <Scroll
          style={{
            ...flex1,
            backgroundColor: color.card(),
            borderRadius: radius.md(),
          }}
        >
          <Text style={{ padding: 12, fontSize: 12, color: color.fg() }}>{props.report}</Text>
        </Scroll>
        <Button label="もう一度試す" onPress={props.onRetry} />
        <Button
          label="データベースをエクスポート"
          variant="secondary"
          onPress={() => {
            void exportDirect();
          }}
        />
        <Button label="エラーレポートのパスをコピー" variant="secondary" onPress={copyReportPath} />
      </View>
    </View>
  );
}
