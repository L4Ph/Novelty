import { appInfo, openUrl, Scroll, View, type ViewStyle } from "nsh";
import {
  center,
  ListGroup,
  ListItem,
  pageEnd,
  Questions,
  screen,
  space,
  SwitchRow,
  toast,
  Txt,
} from "novelty-ui";
import { AppPage } from "../components/AppPage";
import { lookForUpdate, nav, settings, updateSetting, updateUnderWay } from "../store";

const styles = {
  name: { ...center, gap: space.xs, paddingVertical: space.xl } satisfies ViewStyle,
};

const FAQ_ITEMS: { question: string; answer: string[] }[] = [
  {
    question:
      "「小説家になろう」のアカウントでログインできますか？（ブックマーク連携はできますか？）",
    answer: [
      "ログイン機能やブックマークの直接同期機能は提供していません。",
      "プライバシー保護とセキュリティを優先したためです。",
      "代わりに検索機能、ローカルでのライブラリ管理、バックアップを用意しています。",
    ],
  },
  {
    question: "iOS(iPhone/iPad)版はありますか？",
    answer: [
      "iOS も対象として開発していますが、実機での検証は未実施です。",
      "App Store での公開は現在未定です。将来的には対応を検討しています。",
    ],
  },
  {
    question: "「カクヨム」や「ハーメルン」など、他の小説サイトには対応していますか？",
    answer: [
      "「小説家になろう」と「カクヨム」に対応しています。",
      "同じ操作感でランキングや検索、縦書き読書やオフライン保存が使えます。",
    ],
  },
  {
    question: "アプリ内に広告は表示されますか？",
    answer: [
      "一切表示されません。(作者本人が表示されてほしくありません。)",
      "読書への没入感を最優先し、余計な通信を排除しているため、今後も導入予定はありません。",
    ],
  },
  {
    question: "オフラインで読むことはできますか？",
    answer: ["はい、可能です。", "作品を保存しておけば、通信できない環境でも読むことができます。"],
  },
  {
    question: "縦書き表示には対応していますか？",
    answer: [
      "はい、対応しています。",
      "設定から「縦書き」モードに切り替えると、文庫本のような縦書きで閲覧できます。",
      "文字サイズと行間も変えられます。",
    ],
  },
  {
    question: "データのバックアップは可能ですか？",
    answer: [
      "はい、設定の「データとストレージ」から行えます。",
      "ライブラリ、履歴、保存した話のバックアップを作り、そこから復元できます。",
    ],
  },
  {
    question: "推奨環境や対応プラットフォームを教えてください。",
    answer: ["現在は Android と iOS を対象に開発しています。", "iOS は実機での検証が未実施です。"],
  },
  {
    question: "アプリのインストール・アップデート方法は？",
    answer: [
      "Google Playでの配信準備中のため、現在はベータテストとして配布しています。",
      "参加には Google グループへの登録が必要です。",
      "Obtainium などのオープンソースアプリから GitHub Releases の自動更新も使えます。",
    ],
  },
];

export function AboutPage() {
  const info = appInfo();
  const launch = (url: string) => {
    openUrl(url).catch(() => toast("リンクを開けませんでした", "error"));
  };
  return (
    <AppPage title="アプリについて">
      <Scroll style={screen()}>
        <View style={pageEnd}>
          <View style={styles.name}>
            <Txt role="header" accessibilityLevel={1} kind="headline">
              Novelty
            </Txt>
            <Txt kind="small" tone="muted">
              {`バージョン ${info.version ?? "不明"} (${info.build ?? 0})`}
            </Txt>
          </View>
          <ListGroup title="更新">
            <ListItem
              title="更新を確認"
              subtitle={updateUnderWay() ?? undefined}
              onPress={() => {
                void lookForUpdate(false);
              }}
            />
            <SwitchRow
              title="先行版も受け取る"
              subtitle="正式版になる前の版も知らせます"
              checked={settings().isPreview}
              onChange={({ checked }) => {
                void updateSetting("isPreview", checked);
              }}
            />
          </ListGroup>
          <ListGroup title="リンク">
            <ListItem
              title="更新情報"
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
              title="Obtainium（GitHub Releasesから自動更新）"
              external
              onPress={() => launch("https://obtainium.imranr.dev/")}
            />
          </ListGroup>
          <ListGroup title="よくある質問">
            <Questions
              items={FAQ_ITEMS.map(({ question, answer }) => ({
                title: question,
                text: answer.join("\n"),
              }))}
            />
          </ListGroup>
        </View>
      </Scroll>
    </AppPage>
  );
}
