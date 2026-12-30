import { appInfo } from "nsh";
import { ListGroup, ListItem, PageScroll, SwitchRow, TabHeader } from "novelty-ui";
import { nav, settings, updateSetting } from "../store";

export function MorePage() {
  const development = appInfo().development;
  return (
    <PageScroll above="tabs">
      <TabHeader title="もっと" />
      <ListGroup title="読書">
        <SwitchRow
          title="オフラインモード"
          subtitle="保存済みの本文だけを表示します"
          checked={settings().isOfflineMode}
          onChange={({ checked }) => {
            void updateSetting("isOfflineMode", checked);
          }}
        />
        <SwitchRow
          title="シークレットモード"
          subtitle="読んだ作品を履歴に残しません"
          checked={settings().isIncognito}
          onChange={({ checked }) => {
            void updateSetting("isIncognito", checked);
          }}
        />
      </ListGroup>
      <ListGroup title="設定">
        <ListItem title="外観" onPress={() => nav.push({ name: "appearance-settings" })} />
        <ListItem title="本文の表示" onPress={() => nav.push({ name: "reader-settings" })} />
      </ListGroup>
      <ListGroup title="データ">
        <ListItem title="保存した作品" onPress={() => nav.push({ name: "downloads" })} />
        <ListItem title="データとストレージ" onPress={() => nav.push({ name: "storage" })} />
      </ListGroup>
      <ListGroup title="アプリ">
        <ListItem title="アプリについて" onPress={() => nav.push({ name: "about" })} />
      </ListGroup>
      {development ? (
        <ListGroup title="開発">
          <ListItem
            title="コンポーネントギャラリー"
            onPress={() => nav.push({ name: "gallery" })}
          />
        </ListGroup>
      ) : null}
    </PageScroll>
  );
}
