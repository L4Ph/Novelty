import { colorScheme, Scroll, setColorScheme, signal, untracked, View, type ViewStyle } from "nsh";
import {
  BarAction,
  Button,
  CardHead,
  CheckRow,
  confirmAction,
  EmptyState,
  Field,
  Frame,
  HoldMenu,
  Icon,
  IconButton,
  iconNames,
  ListGroup,
  ListItem,
  Loading,
  MenuItem,
  Notice,
  pageEnd,
  Pill,
  ProgressBar,
  Questions,
  RadioRows,
  ReadButton,
  row,
  screen,
  SectionHeader,
  SelectField,
  Separator,
  Sheet,
  SiteTabs,
  SliderRow,
  space,
  Stat,
  SwitchRow,
  TabBar,
  Tabs,
  TitleBar,
  toast,
  Txt,
} from "novelty-ui";
import { AppPage } from "../components/AppPage";
import { settings } from "../store";

const KINDS = ["small", "body", "title", "headline"] as const;

const styles = {
  group: { gap: space.md, paddingHorizontal: space.lg } satisfies ViewStyle,
  pair: {
    ...row,
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  } satisfies ViewStyle,
  wide: { marginHorizontal: space.lg },
  wrap: {
    ...row,
    flexWrap: "wrap",
    gap: space.md,
    paddingHorizontal: space.lg,
  } satisfies ViewStyle,
};

const none = () => undefined;

/** The parts of novelty-ui, in both modes. */
export function GalleryPage() {
  const scheme = signal(colorScheme());
  const text = signal("");
  const choice = signal("a");
  const on = signal(true);
  const amount = signal(50);
  const sheet = signal(false);
  const choices = ["a", "b", "c"].map((value) => ({ value, title: `項目 ${value}` }));
  const tabs = ["a", "b", "c"].map((value) => ({ value, label: `項目${value}` }));
  const back = () => setColorScheme(untracked(() => settings().themeMode));
  return (
    <AppPage title="コンポーネントギャラリー" onBackPress={back} onDismiss={back}>
      <Tabs
        label="プレビューテーマ"
        value={scheme()}
        onChange={({ value }) => {
          scheme.set(value);
          setColorScheme(value);
        }}
        options={[
          { value: "light", label: "ライト" },
          { value: "dark", label: "ダーク" },
        ]}
      />
      <Scroll style={screen()}>
        <View style={pageEnd}>
          <SectionHeader title="文字" />
          <View style={styles.group}>
            {KINDS.map((kind) => (
              <Txt kind={kind}>{`${kind} 吾輩は猫である`}</Txt>
            ))}
            <Txt tone="muted">muted 薄い文字</Txt>
            <Txt tone="destructive">destructive 消す、失敗</Txt>
          </View>
          <SectionHeader title="押す" />
          <ReadButton label="続きから読む" episode="第1話" onPress={none} style={styles.wide} />
          <View style={[styles.wrap, { paddingTop: space.md }]}>
            <Button label="primary" onPress={none} />
            <Button label="secondary" variant="secondary" onPress={none} />
            <Button label="text" variant="text" onPress={none} />
            <Button label="無効" disabled onPress={none} />
            <IconButton icon="magnifyingGlass" label="検索" onPress={none} />
            <IconButton icon="slidersHorizontal" label="絞り込み中" on onPress={none} />
          </View>
          <View style={styles.pair}>
            <BarAction icon="downloadSimple" label="左" onPress={none} />
            <BarAction icon="heart" label="右" onPress={none} />
          </View>
          <SectionHeader title="行き先" />
          <TitleBar title="ページの題" onBack={none}>
            <IconButton icon="copy" label="コピー" onPress={none} />
          </TitleBar>
          <CardHead title="札の題" note="続き" />
          <SiteTabs
            label="見出しになる切り替え"
            value={choice()}
            onChange={({ value }) => choice.set(value)}
            options={tabs}
          >
            <IconButton icon="magnifyingGlass" label="検索" onPress={none} />
          </SiteTabs>
          <TabBar
            label="下のタブ"
            value={choice()}
            onChange={({ value }) => choice.set(value)}
            options={tabs.map((it) => ({ ...it, icon: "books", chosen: "booksFill" }))}
            bottom={0}
          />
          <SectionHeader title="書く、選ぶ" />
          <View style={styles.group}>
            <Field
              label="入力"
              value={text()}
              onChange={({ value }) => text.set(value)}
              placeholder="書き込む"
            />
            <SelectField
              label="選択"
              value={choice()}
              onChange={({ value }) => choice.set(value)}
              items={choices}
            />
            <CheckRow label="チェック" checked={on()} onChange={({ checked }) => on.set(checked)} />
          </View>
          <ListGroup title="設定の行" note="行の下に添える説明">
            <SwitchRow
              title="スイッチ"
              subtitle="説明"
              checked={on()}
              onChange={({ checked }) => on.set(checked)}
            />
            <SwitchRow title="逆" checked={!on()} onChange={({ checked }) => on.set(!checked)} />
            <SliderRow
              label="スライダー"
              value={amount()}
              min={0}
              max={100}
              step={1}
              onChange={({ value }) => amount.set(value)}
              onChangeEnd={none}
            />
            <RadioRows
              label="1つ選ぶ"
              value={choice()}
              onChange={({ value }) => choice.set(value)}
              options={choices}
            />
          </ListGroup>
          <ListGroup title="行">
            <HoldMenu
              title="行の名前"
              trigger={<ListItem title="長押しで開く" icon="bookOpen" onPress={none} />}
            >
              <MenuItem label="保存" icon="downloadSimple" onSelect={none} />
              <MenuItem label="削除" icon="trash" destructive onSelect={none} />
            </HoldMenu>
            <ListItem title="外へ" subtitle="説明" external onPress={none} />
            <Stat label="数" value="5" />
            <Questions items={[{ title: "質問", text: "答え" }]} />
          </ListGroup>
          <Separator />
          <Notice text="お知らせ" onRetry={none} />
          <SectionHeader title="状態" />
          <View style={styles.group}>
            <ProgressBar value={amount()} label="進み具合" />
            <Loading />
            <EmptyState icon="books" title="何もありません" description="説明" />
            <Frame>
              <Txt kind="small">アプリの言葉でないもの</Txt>
            </Frame>
          </View>
          <View style={styles.wrap}>
            <Pill>紙の上の一言</Pill>
            <Button label="通知" variant="secondary" onPress={() => toast("保存しました")} />
            <Button label="シート" variant="secondary" onPress={() => sheet.set(true)} />
            <Button
              label="確認"
              variant="secondary"
              onPress={() => {
                void confirmAction({
                  title: "確認",
                  description: "実行しますか？",
                  confirmLabel: "実行",
                });
              }}
            />
          </View>
          <SectionHeader title="アイコン" />
          <View style={styles.wrap}>
            {iconNames().map((name) => (
              <Icon name={name} />
            ))}
          </View>
        </View>
      </Scroll>
      <Sheet
        title="シート"
        open={sheet()}
        onClose={() => sheet.set(false)}
        footer={<Button label="終わる" onPress={() => sheet.set(false)} />}
      >
        <View style={styles.group}>
          <Txt>中身</Txt>
        </View>
      </Sheet>
    </AppPage>
  );
}
