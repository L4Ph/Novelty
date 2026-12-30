import { appInfo, Scroll, View } from "nsh";
import { ListGroup, ListItem, pageEnd, screen, SwitchRow, TabHeader } from "novelty-ui";
import { nav, settings, updateSetting } from "../store";

export function MorePage() {
  const development = appInfo().development;
  return (
    <Scroll style={screen()}>
      <View style={pageEnd}>
        <TabHeader title="もっと" />
        <ListGroup title="読書">
          <SwitchRow
            title="オフラインモード"
            subtitle="通信せずに保存済みの本文だけを表示します"
            checked={settings().isOfflineMode}
            onChange={({ checked }) => {
              void updateSetting("isOfflineMode", checked);
            }}
          />
          <SwitchRow
            title="シークレットモード"
            subtitle="オンの間に読んだ作品を履歴に記録しません"
            checked={settings().isIncognito}
            onChange={({ checked }) => {
              void updateSetting("isIncognito", checked);
            }}
          />
        </ListGroup>
        <ListGroup title="設定">
          <ListItem
            title="外観"
            icon="sun"
            onPress={() => nav.push({ name: "appearance-settings" })}
          />
          <ListItem
            title="本文の表示"
            icon="bookOpen"
            onPress={() => nav.push({ name: "reader-settings" })}
          />
        </ListGroup>
        <ListGroup title="データ">
          <ListItem
            title="保存した作品"
            icon="downloadSimple"
            onPress={() => nav.push({ name: "downloads" })}
          />
          <ListItem
            title="データとストレージ"
            icon="database"
            onPress={() => nav.push({ name: "storage" })}
          />
        </ListGroup>
        <ListGroup title="アプリ">
          <ListItem
            title="アプリについて"
            icon="info"
            onPress={() => nav.push({ name: "about" })}
          />
        </ListGroup>
        {development ? (
          <ListGroup title="開発">
            <ListItem
              title="コンポーネントギャラリー"
              icon="gearSix"
              onPress={() => nav.push({ name: "gallery" })}
            />
          </ListGroup>
        ) : null}
      </View>
    </Scroll>
  );
}
