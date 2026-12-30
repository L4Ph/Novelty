import { announce, Clipboard } from "nsh";
import {
  Button,
  flex1,
  Frame,
  Inset,
  Scroll,
  sheet,
  showAlert,
  showError,
  TabHeader,
  toast,
  Txt,
  View,
} from "novelty-ui";
import * as data from "../data";
import { backUp, reportPath, setBlocking } from "../store";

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
    <View style={sheet()}>
      <TabHeader title="データを更新できませんでした" />
      <Inset style={flex1}>
        <Txt strong center>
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
      </Inset>
    </View>
  );
}
