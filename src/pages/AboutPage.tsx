import { appInfo, openUrl } from "nsh";
import {
  center,
  Inset,
  type Layout,
  ListGroup,
  ListItem,
  PageScroll,
  space,
  SwitchRow,
  toast,
  Txt,
  View,
} from "novelty-ui";
import { AppPage } from "../components/AppPage";
import { lookForUpdate, nav, settings, updateSetting, updateUnderWay } from "../store";

const name = { ...center, gap: space.xs } satisfies Layout;

export function AboutPage() {
  const info = appInfo();
  const launch = (url: string) => {
    openUrl(url).catch(() => toast("リンクを開けませんでした", "error"));
  };
  return (
    <AppPage title="アプリについて">
      <PageScroll above="edge">
        <Inset>
          <View style={name}>
            <Txt role="header" accessibilityLevel={1} kind="headline">
              Novelty
            </Txt>
            <Txt kind="small" tone="muted">
              {`バージョン ${info.version ?? "不明"} (${info.build ?? 0})`}
            </Txt>
          </View>
        </Inset>
        <ListGroup title="更新">
          <ListItem
            title="更新を確認"
            subtitle={updateUnderWay() ?? undefined}
            onPress={() => {
              void lookForUpdate(false);
            }}
          />
          <SwitchRow
            title="プレリリース版も受け取る"
            subtitle="正式リリース前のバージョンもお知らせします"
            checked={settings().isPreview}
            onChange={({ checked }) => {
              void updateSetting("isPreview", checked);
            }}
          />
        </ListGroup>
        <ListGroup title="リンク">
          <ListItem
            title="リリースノート"
            external
            onPress={() => launch("https://github.com/L4Ph/Novelty/releases")}
          />
          <ListItem
            title="ソースコード"
            external
            onPress={() => launch("https://github.com/L4Ph/Novelty")}
          />
          <ListItem
            title="ライセンス"
            external
            onPress={() => launch("https://github.com/L4Ph/Novelty/blob/main/LICENSE")}
          />
          <ListItem
            title="オープンソースライセンス"
            onPress={() => nav.push({ name: "licenses" })}
          />
          <ListItem
            title="プライバシーポリシー"
            external
            onPress={() => launch("https://github.com/L4Ph/Novelty/blob/main/PRIVACY_POLICY.md")}
          />
        </ListGroup>
        <ListGroup title="ベータ版">
          <ListItem
            title="ベータ版に参加（Google Play）"
            external
            onPress={() => launch("https://play.google.com/apps/testing/moe.l4ph.novelty")}
          />
          <ListItem
            title="ベータ版のGoogleグループ"
            external
            onPress={() => launch("https://groups.google.com/g/novelty-app")}
          />
          <ListItem
            title="Obtainiumで自動更新（GitHub Releases）"
            external
            onPress={() => launch("https://obtainium.imranr.dev/")}
          />
        </ListGroup>
      </PageScroll>
    </AppPage>
  );
}
