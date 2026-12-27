import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from "nsh/base";
import { openUrl, Scroll, signal, Text, View } from "nsh";
import { AppPage } from "../components/AppPage";
import { LinkRow, SectionHeader } from "../ui/LinkRow";
import { color, divider, screen } from "../ui/theme";
import { nav, toast } from "../store";

const FAQ_ITEMS: { question: string; answer: string[] }[] = [
  {
    question: "「小説家になろう」のアカウントでログインできますか？（ブックマーク連携はできますか？）",
    answer: [
      "ログイン機能やブックマークの直接同期機能は提供していません。",
      "プライバシー保護とセキュリティを優先したためです。",
      "代わりに検索機能、ローカルでのライブラリ管理、バックアップを用意しています。",
    ],
  },
  {
    question: "iOS(iPhone/iPad)版はありますか？",
    answer: [
      "技術的には対応しており、ソースコードからビルドすれば動作するはずですが、未検証です。",
      "App Store での公開も現在未定です。将来的には対応を検討しています。",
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
    answer: ["はい、可能です。", "小説をダウンロードしておけば、通信できない環境でも読むことができます。"],
  },
  {
    question: "縦書き表示には対応していますか？",
    answer: [
      "はい、対応しています。",
      "設定から「縦書き」モードに切り替えると、文庫本のような縦書きで閲覧できます。",
      "フォントや文字サイズの変更も可能です。",
    ],
  },
  {
    question: "データのバックアップは可能ですか？",
    answer: [
      "はい、設定の「データとストレージ」から行えます。",
      "ライブラリや閲覧履歴を含むすべてのデータを書き出し（エクスポート）、復元（インポート）できます。",
    ],
  },
  {
    question: "推奨環境や対応プラットフォームを教えてください。",
    answer: [
      "現在はAndroidを主対象として開発・動作確認しています。",
      "Windows、macOS、Linuxでも動作しますが、最適化はAndroidが優先です。",
    ],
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
  const openFaq = signal<string[]>([]);
  const launch = (url: string) => {
    openUrl(url).catch(() => toast(`Could not launch ${url}`));
  };
  return (
    <AppPage title="アプリについて">
      <Scroll style={screen()}>
        <View style={{ paddingBottom: 32 }}>
          <View style={{ alignItems: "center", paddingVertical: 24 }}>
            <Text style={{ fontSize: 28, fontWeight: 700, color: color.primary() }}>Novelty</Text>
            <Text style={{ marginTop: 4, fontSize: 12, color: color.mutedFg() }}>バージョン 1.18.1</Text>
          </View>
          <LinkRow title="更新情報" onPress={() => launch("https://github.com/L4Ph/Novelty/releases")} />
          <LinkRow title="ソースコード" onPress={() => launch("https://github.com/L4Ph/Novelty")} />
          <LinkRow
            title="ライセンス"
            onPress={() => launch("https://github.com/L4Ph/Novelty/blob/main/LICENSE")}
          />
          <LinkRow title="オープンソースライセンス" onPress={() => nav.push({ name: "licenses" })} />
          <LinkRow
            title="プライバシーポリシー"
            onPress={() => launch("https://github.com/L4Ph/Novelty/blob/main/PRIVACY_POLICY.md")}
          />
          <LinkRow
            title="ベータ版に参加（Google Play）"
            onPress={() => launch("https://play.google.com/apps/testing/moe.l4ph.novelty")}
          />
          <LinkRow
            title="ベータ版のGoogleグループ"
            onPress={() => launch("https://groups.google.com/g/novelty-app")}
          />
          <LinkRow
            title="Obtainium（GitHub Releasesから自動更新）"
            onPress={() => launch("https://obtainium.imranr.dev/")}
          />
          <SectionHeader title="よくある質問" />
          <Accordion value={openFaq()} onChange={({ value }) => openFaq.set(value)} style={{ gap: 0 }}>
            {FAQ_ITEMS.map((item, i) => (
              <AccordionItem value={`faq-${i}`} style={divider()}>
                <AccordionTrigger
                  style={{ paddingHorizontal: 16, paddingVertical: 14 }}
                  activeStyle={{ opacity: 0.7 }}
                >
                  <Text style={{ fontSize: 14, fontWeight: 500, color: color.fg() }}>
                    {item.question}
                  </Text>
                </AccordionTrigger>
                <AccordionPanel style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
                  <Text style={{ fontSize: 13, lineHeight: 20, color: color.mutedFg() }}>
                    {item.answer.join("\n")}
                  </Text>
                </AccordionPanel>
              </AccordionItem>
            ))}
          </Accordion>
        </View>
      </Scroll>
    </AppPage>
  );
}
