import { announce, computed, Scroll, View } from "nsh";
import {
  confirmAction,
  ListGroup,
  ListItem,
  Loading,
  Notice,
  pageEnd,
  screen,
  showAlert,
  showError,
  Stat,
  toast,
} from "novelty-ui";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { backUp, nav, restore, setBlocking, stats } from "../store";

const sizeLabel = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function StoragePage() {
  const info = computed(async () => stats());

  const exportDatabase = async () => {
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

  const importDatabase = async () => {
    const ok = await confirmAction({
      title: "バックアップから復元しますか？",
      description:
        "現在のデータはすべてバックアップの内容に置き換わります。この操作は取り消せません。",
      confirmLabel: "復元",
      destructive: true,
    });
    if (!ok) return;
    setBlocking("バックアップから復元中…");
    try {
      const restored = await restore();
      setBlocking(null);
      if (!restored) {
        toast("復元をキャンセルしました");
        return;
      }
      nav.setRoutes([{ name: "home" }]);
      announce("バックアップから復元しました");
      toast("バックアップから復元しました");
    } catch (e) {
      setBlocking(null);
      await showError(data.toAppError(e, "復元できませんでした"));
    }
  };

  const error = () =>
    info.error() ? data.toAppError(info.error(), "使用状況を読み込めませんでした") : null;

  return (
    <AppPage title="データとストレージ">
      <Scroll style={screen()}>
        <View style={pageEnd}>
          <ListGroup
            title="バックアップ"
            note="ライブラリ、履歴、保存した話をバックアップします。設定は含まれません。"
          >
            <ListItem
              title="バックアップを作成"
              subtitle="ファイルに保存します"
              icon="downloadSimple"
              onPress={() => {
                void exportDatabase();
              }}
            />
            <ListItem
              title="バックアップから復元"
              subtitle="現在のデータはすべて置き換わります"
              icon="arrowsClockwise"
              onPress={() => {
                void importDatabase();
              }}
            />
          </ListGroup>
          <If when={info() === undefined && info.loading()}>
            <Loading />
          </If>
          <If when={error() !== null}>
            <Notice text={error()?.title ?? ""} />
          </If>
          <If when={info() !== undefined && !error()}>
            <ListGroup title="使用状況">
              <Stat label="作品" value={`${info()?.novels ?? 0}件`} />
              <Stat label="ライブラリ" value={`${info()?.library ?? 0}件`} />
              <Stat label="履歴" value={`${info()?.history ?? 0}件`} />
              <Stat label="保存済みの本文" value={`${info()?.contents ?? 0}話`} />
              <Stat label="本文の容量" value={sizeLabel(info()?.contentBytes ?? 0)} />
            </ListGroup>
          </If>
        </View>
      </Scroll>
    </AppPage>
  );
}
