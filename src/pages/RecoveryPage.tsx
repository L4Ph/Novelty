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
    setBlocking("バックアップを作成中…");
    try {
      const saved = await backUp();
      setBlocking(null);
      if (saved === null) {
        toast("バックアップをキャンセルしました");
        return;
      }
      announce("バックアップを作成しました");
      await showAlert("バックアップを作成しました", `次の場所に保存しました。\n${saved}`);
    } catch (e) {
      setBlocking(null);
      await showError(data.toAppError(e, "バックアップを作成できませんでした"));
    }
  };

  const copyReportPath = () => {
    const path = reportPath();
    if (!path) {
      toast("エラーレポートが見つかりませんでした", "error");
      return;
    }
    Clipboard.writeText(path)
      .then(() => toast("エラーレポートの保存場所をコピーしました"))
      .catch((e) => {
        toast(data.errorMessage(e, "エラーレポートの保存場所をコピーできませんでした"), "error");
      });
  };

  return (
    <View style={styles.page()}>
      <TabHeader title="データを更新できませんでした" />
      <View style={styles.body}>
        <Txt weight="semibold" center>
          「再試行」で直らないときは、エラーレポートを開発者に送ってください。
        </Txt>
        <Txt kind="small" tone="muted" center>
          エラーレポートの保存場所は下のボタンでコピーできます。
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
          label="バックアップを作成"
          variant="secondary"
          onPress={() => {
            void exportDirect();
          }}
        />
        <Button
          label="エラーレポートの保存場所をコピー"
          variant="secondary"
          onPress={copyReportPath}
        />
      </View>
    </View>
  );
}
