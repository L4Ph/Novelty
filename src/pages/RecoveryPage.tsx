import { announce, Clipboard, Scroll, Text, View } from "nsh";
import * as data from "../data";
import { Button } from "../ui/Button";
import { showAlert, showError } from "../ui/Dialog";
import { color, flex1, radius, space, type } from "../ui/theme";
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
      const saved = await data.backupExportDirect(backupName());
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

  const copyReportPath = () => {
    const path = data.errorReportPath();
    if (!path) {
      toast("エラーレポートが見つかりませんでした", "error");
      return;
    }
    Clipboard.writeText(path)
      .then(() => toast("エラーレポートのパスをコピーしました"))
      .catch((e) => {
        toast(data.errorMessage(e, "エラーレポートのパスをコピーできませんでした"), "error");
      });
  };

  return (
    <View
      style={{
        ...flex1,
        backgroundColor: color.bg(),
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <View
        style={{
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          borderBottomWidth: 1,
          borderBottomColor: color.border(),
        }}
      >
        <Text
          role="header"
          accessibilityLevel={1}
          style={{ ...type.callout, fontWeight: 700, color: color.fg() }}
        >
          データベースの更新に失敗しました
        </Text>
      </View>
      <View style={{ ...flex1, padding: space.xl, gap: space.md }}>
        <Text style={{ ...type.callout, fontWeight: 700, textAlign: "center", color: color.fg() }}>
          読書データの更新中に問題が発生しました。
        </Text>
        <Text style={{ ...type.footnote, textAlign: "center", color: color.mutedFg() }}>
          同じ問題が続く場合は、以下のボタンからエラーレポートを送付してください。
        </Text>
        <Scroll
          style={{
            ...flex1,
            backgroundColor: color.card(),
            borderRadius: radius.md(),
            borderWidth: 1,
            borderColor: color.border(),
          }}
        >
          <Text role="alert" style={{ padding: space.md, ...type.caption, color: color.fg() }}>
            {props.report}
          </Text>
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
