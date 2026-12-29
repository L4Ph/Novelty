import { announce, Clipboard, Scroll, View, type ViewStyle } from "nsh";
import {
  Button,
  flex1,
  Frame,
  screen,
  showAlert,
  showError,
  space,
  TabHeader,
  toast,
  Txt,
} from "novelty-ui";
import * as data from "../data";
import { backUp, reportPath, setBlocking } from "../store";

const styles = {
  page: (): ViewStyle => ({
    ...screen(),
    paddingTop: "env(safe-area-inset-top)",
    paddingBottom: "env(safe-area-inset-bottom)",
  }),
  body: { ...flex1, gap: space.md, padding: space.lg } satisfies ViewStyle,
};

export function RecoveryPage(props: { report: string; onRetry: () => void }) {
  const exportDirect = async () => {
    setBlocking("バックアップを作っています…");
    try {
      const saved = await backUp();
      setBlocking(null);
      if (saved === null) {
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
    const path = reportPath();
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
        <Txt weight="semibold" center>
          読書データの更新中に問題が発生しました。
        </Txt>
        <Txt kind="small" tone="muted" center>
          同じ問題が続く場合は、以下のボタンからエラーレポートを送付してください。
        </Txt>
        <Frame style={flex1}>
          <Scroll style={flex1}>
            <Txt role="alert" kind="small">
              {props.report}
            </Txt>
          </Scroll>
        </Frame>
        <Button label="再試行" onPress={props.onRetry} />
        <Button
          label="バックアップを作る"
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
