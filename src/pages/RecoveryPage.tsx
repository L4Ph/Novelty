import { announce, Clipboard, Scroll, View, type ViewStyle } from "nsh";
import { Db } from "novelty-native";
import * as data from "../data";
import { Button } from "../ui/Button";
import { showAlert, showError } from "../ui/Dialog";
import { TabHeader } from "../components/PageHeader";
import { Txt } from "../ui/Txt";
import { flex1, inputShell, screen, space } from "../ui/theme";
import { toast } from "../ui/toasts";
import { setBlocking } from "../store";

const styles = {
  page: (): ViewStyle => ({
    ...screen(),
    paddingTop: "env(safe-area-inset-top)",
    paddingBottom: "env(safe-area-inset-bottom)",
  }),
  body: { ...flex1, gap: space.md, padding: space.page } as ViewStyle,
  report: (): ViewStyle => ({ ...inputShell(), ...flex1 }),
};

function backupName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `novelty_backup_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_v20.db`;
}

export function RecoveryPage(props: { report: string; onRetry: () => void }) {
  const exportDirect = async () => {
    setBlocking("バックアップを作っています…");
    try {
      const saved = await Db.backupExportDirect(backupName());
      setBlocking(null);
      if (saved === null || saved === undefined) {
        toast("バックアップをキャンセルしました");
        return;
      }
      announce("バックアップを作りました");
      await showAlert("バックアップを作りました", `バックアップファイルを保存しました:\n${saved}`);
    } catch (e) {
      setBlocking(null);
      await showError(data.toAppError(e, "バックアップを作れませんでした"));
    }
  };

  const copyReportPath = () => {
    const path = Db.errorReportPath();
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
    <View style={styles.page()}>
      <TabHeader title="読書データを更新できませんでした" />
      <View style={styles.body}>
        <Txt weight={600} style={{ textAlign: "center" }}>
          読書データの更新中に問題が発生しました。
        </Txt>
        <Txt kind="small" tone="muted" style={{ textAlign: "center" }}>
          同じ問題が続く場合は、以下のボタンからエラーレポートを送付してください。
        </Txt>
        <Scroll style={styles.report()}>
          <Txt role="alert" kind="small">
            {props.report}
          </Txt>
        </Scroll>
        <Button label="再試行" onPress={props.onRetry} />
        <Button
          label="バックアップを作る"
          variant="outline"
          onPress={() => {
            void exportDirect();
          }}
        />
        <Button label="エラーレポートのパスをコピー" variant="outline" onPress={copyReportPath} />
      </View>
    </View>
  );
}
