import { Scroll, View } from "nsh";
import { LinkRow, SectionHeader } from "../ui/LinkRow";
import { SwitchRow } from "../ui/SwitchRow";
import { screen } from "../ui/theme";
import { nav, settings, updateSetting } from "../store";

export function MorePage() {
  return (
    <Scroll style={screen()}>
      <View style={{ paddingBottom: 32 }}>
        <SectionHeader title="読み方" />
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
        <SectionHeader title="機能" />
        <LinkRow
          title="ダウンロード"
          icon="download"
          onPress={() => nav.push({ name: "downloads" })}
        />
        <SectionHeader title="設定" />
        <LinkRow
          title="表示設定"
          icon="sun"
          onPress={() => nav.push({ name: "appearance-settings" })}
        />
        <LinkRow
          title="閲覧設定"
          icon="book-open"
          onPress={() => nav.push({ name: "reader-settings" })}
        />
        <LinkRow
          title="データとストレージ"
          icon="database"
          onPress={() => nav.push({ name: "storage" })}
        />
        <SectionHeader title="アプリ情報" />
        <LinkRow title="アプリについて" icon="info" onPress={() => nav.push({ name: "about" })} />
      </View>
    </Scroll>
  );
}
