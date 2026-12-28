import { appInfo, Scroll, View } from "nsh";
import { TabHeader } from "../components/PageHeader";
import { ListItem } from "../ui/ListItem";
import { ListGroup } from "../ui/Surface";
import { SwitchRow } from "../ui/SwitchRow";
import { screen, space } from "../ui/theme";
import { nav, settings, updateSetting } from "../store";

export function MorePage() {
  const development = appInfo().development;
  return (
    <Scroll style={screen()}>
      <View style={{ paddingBottom: space.xxl }}>
        <TabHeader title="もっと" />
        <ListGroup title="読書環境">
          <SwitchRow
            title="オフラインモード"
            subtitle="通信を行わず、保存済みのコンテンツのみ利用します"
            checked={settings().isOfflineMode}
            onChange={(checked) => {
              void updateSetting("isOfflineMode", checked);
            }}
          />
          <SwitchRow
            title="シークレットモード"
            subtitle="閲覧履歴の記録を一時停止します"
            checked={settings().isIncognito}
            onChange={(checked) => {
              void updateSetting("isIncognito", checked);
            }}
          />
        </ListGroup>
        <ListGroup title="設定">
          <ListItem
            title="表示設定"
            icon="sun"
            onPress={() => nav.push({ name: "appearance-settings" })}
          />
          <ListItem
            title="閲覧設定"
            icon="book-open"
            onPress={() => nav.push({ name: "reader-settings" })}
          />
        </ListGroup>
        <ListGroup title="データ">
          <ListItem
            title="ダウンロード"
            icon="download"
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
              icon="settings"
              onPress={() => nav.push({ name: "gallery" })}
            />
          </ListGroup>
        ) : null}
      </View>
    </Scroll>
  );
}
