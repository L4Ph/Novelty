import { colorScheme, Scroll, setColorScheme, signal, Text, untracked, View } from "nsh";
import { AppPage } from "../components/AppPage";
import { Badge } from "../ui/Badge";
import { Button, IconButton } from "../ui/Button";
import { CheckRow } from "../ui/CheckRow";
import { BlockingDialog, confirmAction, showAlert, showError } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { Icon, type IconName } from "../ui/Icon";
import { ListItem } from "../ui/ListItem";
import { Loading } from "../ui/Loading";
import { AppMenuItem, AppMenuSeparator, MenuPopup, MenuTriggerRow } from "../ui/Menu";
import { ProgressBar } from "../ui/ProgressBar";
import { RadioRow } from "../ui/RadioRow";
import { Segmented } from "../ui/Segmented";
import { SelectField } from "../ui/SelectField";
import { SliderRow } from "../ui/SliderRow";
import { ListGroup, SectionHeader, Surface } from "../ui/Surface";
import { SwitchRow } from "../ui/SwitchRow";
import { TabBar } from "../ui/TabBar";
import { Tabs } from "../ui/Tabs";
import { color, radius, row, screen, space, type } from "../ui/theme";
import { settings, toast } from "../store";

const ICON_NAMES: IconName[] = [
  "arrow-left",
  "search",
  "sliders-horizontal",
  "more-horizontal",
  "chevron-right",
  "chevron-down",
  "check",
  "heart",
  "download",
  "trash-2",
  "book-open",
  "x",
  "sun",
  "moon",
  "monitor",
  "wifi-off",
  "eye-off",
  "database",
  "info",
  "settings",
  "library",
  "compass",
  "history",
  "cloud-off",
  "copy",
  "refresh-cw",
  "circle-alert",
  "circle-check",
  "external-link",
];

export function GalleryPage() {
  const scheme = signal<"light" | "dark">(colorScheme());
  const fieldValue = signal("");
  const selectValue = signal("a");
  const switchOn = signal(true);
  const checkOn = signal(true);
  const radioValue = signal("a");
  const sliderValue = signal(50);
  const segmentedValue = signal("a");
  const tabValue = signal("a");
  const menuOpen = signal(false);
  const loading = signal(false);

  const demoItems = [
    { value: "a", title: "項目 A" },
    { value: "b", title: "項目 B" },
    { value: "c", title: "項目 C" },
  ];

  return (
    <AppPage
      title="コンポーネントギャラリー"
      onBackPress={() => setColorScheme(untracked(() => settings().themeMode))}
      onDismiss={() => setColorScheme(untracked(() => settings().themeMode))}
    >
      <Scroll style={screen()}>
        <View style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 32px)", gap: space.xs }}>
          <SectionHeader title="外観" />
          <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
            <Segmented
              label="プレビューテーマ"
              value={scheme()}
              onChange={(value) => {
                const next = value as "light" | "dark";
                scheme.set(next);
                setColorScheme(next);
              }}
              options={[
                { value: "light", label: "ライト" },
                { value: "dark", label: "ダーク" },
              ]}
            />
            <Text style={{ ...type.footnote, color: color.mutedFg() }}>
              ここでの切り替えはギャラリー内のプレビュー用です。
            </Text>
          </View>

          <SectionHeader title="タイポグラフィ" />
          <View style={{ paddingHorizontal: space.lg, gap: space.xs }}>
            <Text style={{ ...type.display, color: color.fg() }}>Display 28</Text>
            <Text style={{ ...type.headline, color: color.fg() }}>Headline 24</Text>
            <Text style={{ ...type.title, color: color.fg() }}>Title 20</Text>
            <Text style={{ ...type.callout, color: color.fg() }}>Callout 17</Text>
            <Text style={{ ...type.body, color: color.fg() }}>Body 15 あいうえお</Text>
            <Text style={{ ...type.bodyStrong, color: color.fg() }}>Body strong 15</Text>
            <Text style={{ ...type.footnote, color: color.mutedFg() }}>Footnote 13</Text>
            <Text style={{ ...type.caption, color: color.mutedFg() }}>Caption 12</Text>
          </View>

          <SectionHeader title="ボタン" />
          <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
            {(["primary", "outline", "ghost", "destructive"] as const).map((variant) => (
              <View style={{ ...row, flexWrap: "wrap", gap: space.sm }}>
                <Button label={`${variant} md`} variant={variant} onPress={() => undefined} />
                <Button
                  label={`${variant} sm`}
                  variant={variant}
                  size="sm"
                  onPress={() => undefined}
                />
                <Button
                  label={`${variant} lg`}
                  variant={variant}
                  size="lg"
                  onPress={() => undefined}
                />
                <Button
                  label="アイコン付き"
                  variant={variant}
                  icon="download"
                  onPress={() => undefined}
                />
                <Button label="無効" variant={variant} disabled onPress={() => undefined} />
                <Button label="処理中" variant={variant} busy onPress={() => undefined} />
              </View>
            ))}
          </View>

          <SectionHeader title="アイコンボタン" />
          <View style={{ ...row, flexWrap: "wrap", gap: space.sm, paddingHorizontal: space.lg }}>
            <IconButton icon="search" label="検索" onPress={() => undefined} />
            <IconButton icon="search" label="検索 sm" size="sm" onPress={() => undefined} />
            <IconButton icon="search" label="検索 lg" size="lg" onPress={() => undefined} />
            <IconButton icon="heart" label="お気に入り" selected onPress={() => undefined} />
            <IconButton
              icon="sliders-horizontal"
              label="絞り込み"
              selected
              onPress={() => undefined}
            />
            <IconButton
              icon="trash-2"
              label="削除"
              variant="destructive"
              onPress={() => undefined}
            />
            <IconButton icon="download" label="無効" disabled onPress={() => undefined} />
          </View>

          <SectionHeader title="フィールド" />
          <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
            <Field
              label="通常"
              value={fieldValue()}
              onChange={fieldValue.set}
              placeholder="入力してください"
            />
            <Field
              label="説明付き"
              value={fieldValue()}
              onChange={fieldValue.set}
              description="説明テキスト"
            />
            <Field
              label="エラー"
              value={fieldValue()}
              onChange={fieldValue.set}
              error="入力に誤りがあります"
            />
            <SelectField
              label="セレクト"
              value={selectValue()}
              onChange={selectValue.set}
              items={demoItems}
            />
          </View>

          <ListGroup title="スイッチ・ラジオ">
            <SwitchRow title="スイッチ ON" checked={switchOn()} onChange={switchOn.set} />
            <SwitchRow
              title="スイッチ OFF"
              subtitle="説明付き"
              checked={!switchOn()}
              onChange={(v) => switchOn.set(!v)}
            />
            <SwitchRow title="スイッチ 無効" checked={true} disabled onChange={() => undefined} />
            <RadioRow
              label="ラジオ"
              value={radioValue()}
              onChange={radioValue.set}
              options={[
                { value: "a", title: "選択肢 A", description: "説明 A" },
                { value: "b", title: "選択肢 B", description: "説明 B" },
              ]}
            />
          </ListGroup>

          <SectionHeader title="チェック" />
          <View style={{ paddingHorizontal: space.lg }}>
            <CheckRow label="チェック ON" checked={checkOn()} onChange={checkOn.set} />
            <CheckRow label="チェック OFF" checked={!checkOn()} onChange={(v) => checkOn.set(!v)} />
            <CheckRow label="チェック 無効" checked={true} disabled onChange={() => undefined} />
          </View>

          <ListGroup title="スライダー">
            <SliderRow
              label="スライダー"
              value={sliderValue()}
              min={0}
              max={100}
              step={1}
              format={(v) => String(v)}
              onChange={sliderValue.set}
            />
          </ListGroup>

          <SectionHeader title="セグメント・タブ" />
          <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
            <Segmented
              label="セグメント"
              value={segmentedValue()}
              onChange={segmentedValue.set}
              options={[
                { value: "a", label: "A" },
                { value: "b", label: "B" },
                { value: "c", label: "C" },
              ]}
            />
            <Tabs
              label="タブ"
              value={tabValue()}
              onChange={tabValue.set}
              options={[
                { value: "a", label: "日間" },
                { value: "b", label: "週間" },
                { value: "c", label: "月間" },
              ]}
            />
            <TabBar
              label="下部のタブ"
              value={tabValue()}
              onChange={tabValue.set}
              options={[
                { value: "a", label: "ライブラリ", icon: "library" },
                { value: "b", label: "見つける", icon: "compass" },
                { value: "c", label: "履歴", icon: "history" },
              ]}
            />
          </View>

          <SectionHeader title="バッジ・進捗・ローディング" />
          <View style={{ ...row, flexWrap: "wrap", gap: space.sm, paddingHorizontal: space.lg }}>
            <Badge label="neutral" />
            <Badge label="primary" tone="primary" />
            <Badge label="success" tone="success" />
            <Badge label="warning" tone="warning" />
            <Badge label="danger" tone="danger" />
          </View>
          <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
            <ProgressBar value={sliderValue()} label="進捗" />
            <Loading label="読み込み中" compact />
          </View>

          <ListGroup title="リスト行">
            <ListItem title="通常の行" icon="book-open" onPress={() => undefined} />
            <ListItem
              title="説明付きの行"
              subtitle="補足テキスト"
              icon="database"
              onPress={() => undefined}
            />
            <ListItem title="外部リンク" external onPress={() => undefined} />
            <ListItem title="無効な行" disabled onPress={() => undefined} />
          </ListGroup>

          <SectionHeader title="メニュー・ダイアログ・トースト" />
          <View style={{ ...row, flexWrap: "wrap", gap: space.sm, paddingHorizontal: space.lg }}>
            <MenuTriggerRow>
              <MenuPopup
                open={menuOpen()}
                onOpenChange={menuOpen.set}
                trigger={
                  <Button
                    label="メニューを開く"
                    variant="outline"
                    expanded={menuOpen()}
                    hasPopup
                    onPress={() => menuOpen.set(true)}
                  />
                }
              >
                <AppMenuItem
                  label="項目 1"
                  onSelect={() => {
                    menuOpen.set(false);
                    toast("項目 1 を選択しました");
                  }}
                />
                <AppMenuItem label="項目 2" icon="copy" onSelect={() => menuOpen.set(false)} />
                <AppMenuSeparator />
                <AppMenuItem
                  label="削除"
                  icon="trash-2"
                  destructive
                  onSelect={() => menuOpen.set(false)}
                />
              </MenuPopup>
            </MenuTriggerRow>
            <Button
              label="アラート"
              variant="outline"
              onPress={() => {
                void showAlert("アラート", "これはアラートの説明です。");
              }}
            />
            <Button
              label="確認"
              variant="outline"
              onPress={() => {
                void confirmAction({
                  title: "確認",
                  description: "実行しますか？",
                  confirmLabel: "実行",
                }).then((ok) => toast(ok ? "実行しました" : "キャンセルしました"));
              }}
            />
            <Button
              label="エラー"
              variant="outline"
              onPress={() => {
                void showError({
                  title: "エラーの例",
                  message: "処理を完了できませんでした。",
                  detail: "Error: sample detail",
                });
              }}
            />
            <Button label="情報トースト" variant="outline" onPress={() => toast("保存しました")} />
            <Button
              label="エラートースト"
              variant="destructive"
              onPress={() => toast("保存できませんでした", "error")}
            />
            <Button
              label={loading() ? "処理中…" : "ブロッキング表示"}
              variant="outline"
              onPress={() => {
                loading.set(true);
                setTimeout(() => loading.set(false), 1500);
              }}
            />
          </View>

          <SectionHeader title="空状態" />
          <Surface style={{ marginHorizontal: space.lg }}>
            <EmptyState
              icon="library"
              title="空状態のタイトル"
              description="空状態の説明テキスト"
              action={<Button label="アクション" variant="outline" onPress={() => undefined} />}
            />
          </Surface>

          <SectionHeader title="アイコン" />
          <View style={{ ...row, flexWrap: "wrap", gap: space.md, paddingHorizontal: space.lg }}>
            {ICON_NAMES.map((name) => (
              <View style={{ alignItems: "center", width: 72, gap: space.xs }}>
                <Icon name={name} size="lg" />
                <Text style={{ ...type.caption, color: color.mutedFg(), textAlign: "center" }}>
                  {name}
                </Text>
              </View>
            ))}
          </View>

          <SectionHeader title="角丸・余白" />
          <View style={{ ...row, flexWrap: "wrap", gap: space.md, paddingHorizontal: space.lg }}>
            {(["sm", "md", "lg", "full"] as const).map((tier) => (
              <View
                style={{
                  width: 64,
                  height: 48,
                  borderRadius: radius[tier](),
                  backgroundColor: color.muted(),
                  borderWidth: 1,
                  borderColor: color.border(),
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ ...type.caption, color: color.mutedFg() }}>{tier}</Text>
              </View>
            ))}
          </View>
        </View>
      </Scroll>
      <BlockingDialog label={loading() ? "処理中" : null} />
    </AppPage>
  );
}
