import { appInfo, Scroll, View } from "nsh";
import { BookOpen, Database, DownloadSimple, GearSix, Info, Sun } from "nsh-icon-phosphor";
import { TabHeader } from "../components/PageHeader";
import { ListGroup, ListItem } from "../ui/Rows";
import { SwitchRow } from "../ui/SwitchRow";
import { pageEnd, screen } from "../ui/theme";
import { nav, settings, updateSetting } from "../store";

export function MorePage() {
  const development = appInfo().development;
  return (
    <Scroll style={screen()}>
      <View style={pageEnd}>
        <TabHeader title="もっと" />
        <ListGroup title="読書環境">
          <SwitchRow
            title="オフラインモード"
            subtitle="通信せず、保存済みの本文だけを読みます"
            checked={settings().isOfflineMode}
            onChange={(checked) => {
              void updateSetting("isOfflineMode", checked);
            }}
          />
          <SwitchRow
            title="シークレットモード"
            subtitle="履歴の記録を一時停止します"
            checked={settings().isIncognito}
            onChange={(checked) => {
              void updateSetting("isIncognito", checked);
            }}
          />
        </ListGroup>
        <ListGroup title="設定">
          <ListItem
            title="表示設定"
            icon={Sun}
            onPress={() => nav.push({ name: "appearance-settings" })}
          />
          <ListItem
            title="閲覧設定"
            icon={BookOpen}
            onPress={() => nav.push({ name: "reader-settings" })}
          />
        </ListGroup>
        <ListGroup title="データ">
          <ListItem
            title="保存した作品"
            icon={DownloadSimple}
            onPress={() => nav.push({ name: "downloads" })}
          />
          <ListItem
            title="データとストレージ"
            icon={Database}
            onPress={() => nav.push({ name: "storage" })}
          />
        </ListGroup>
        <ListGroup title="アプリ">
          <ListItem
            title="アプリについて"
            icon={Info}
            onPress={() => nav.push({ name: "about" })}
          />
        </ListGroup>
        {development ? (
          <ListGroup title="開発">
            <ListItem
              title="コンポーネントギャラリー"
              icon={GearSix}
              onPress={() => nav.push({ name: "gallery" })}
            />
          </ListGroup>
        ) : null}
      </View>
    </Scroll>
  );
}
