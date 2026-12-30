import { colorScheme, setColorScheme, signal, untracked } from "nsh";
import {
  BarAction,
  Button,
  CardHead,
  CheckGroup,
  CheckRow,
  confirmAction,
  EmptyState,
  Entry,
  EntryTitle,
  Field,
  Frame,
  Icon,
  IconButton,
  iconNames,
  Inset,
  type Layout,
  ListGroup,
  ListItem,
  Loading,
  Notice,
  PageScroll,
  Pill,
  ProgressBar,
  RadioRows,
  ReadButton,
  row,
  SectionHeader,
  SelectField,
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
  View,
} from "novelty-ui";
import { AppPage } from "../components/AppPage";
import { settings } from "../store";

const KINDS = ["small", "body", "title", "headline"] as const;

const pair = { ...row, gap: space.sm } satisfies Layout;
const wrap = { ...row, flexWrap: "wrap", gap: space.md } satisfies Layout;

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
      <PageScroll above="edge">
        <SectionHeader title="文字" />
        <Inset>
          {KINDS.map((kind) => (
            <Txt kind={kind}>{`${kind} 吾輩は猫である`}</Txt>
          ))}
          <Txt tone="muted">muted 薄い文字</Txt>
          <Txt tone="destructive">destructive 消す、失敗</Txt>
        </Inset>
        <SectionHeader title="押す" />
        <Inset>
          <ReadButton label="続きから読む" episode="第1話" onPress={none} />
          <View style={wrap}>
            <Button label="primary" onPress={none} />
            <Button label="secondary" variant="secondary" onPress={none} />
            <Button label="text" variant="text" onPress={none} />
            <Button label="無効" disabled onPress={none} />
            <IconButton icon="magnifyingGlass" label="検索" onPress={none} />
            <IconButton icon="slidersHorizontal" label="絞り込み中" on onPress={none} />
          </View>
          <View style={pair}>
            <BarAction icon="downloadSimple" label="左" onPress={none} />
            <BarAction icon="heart" label="右" onPress={none} />
          </View>
        </Inset>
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
        <Inset>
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
          <CheckGroup label="いくつでも">
            <CheckRow label="チェック" checked={on()} onChange={({ checked }) => on.set(checked)} />
          </CheckGroup>
        </Inset>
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
          <ListItem title="外へ" subtitle="説明" external onPress={none} />
          <Stat label="数" value="5" />
        </ListGroup>
        <SectionHeader title="一覧の項目">
          <Txt kind="small" tone="muted">
            長押しで開く
          </Txt>
        </SectionHeader>
        <Entry
          title="作品の題"
          label="作品の題"
          note="未読3"
          menu={[{ label: "削除", destructive: true, onSelect: none }]}
          action={<IconButton icon="downloadSimple" label="保存" quiet onPress={none} />}
          onPress={none}
        >
          <EntryTitle>作品の題</EntryTitle>
          <Txt kind="small" tone="muted">
            作者
          </Txt>
        </Entry>
        <Notice text="お知らせ" onRetry={none} />
        <SectionHeader title="状態" />
        <Inset>
          <ProgressBar value={amount()} label="進み具合" />
          <Loading />
          <EmptyState icon="books" title="何もありません" description="説明" />
          <Frame>
            <Txt kind="small">アプリの言葉でないもの</Txt>
          </Frame>
        </Inset>
        <Inset>
          <View style={wrap}>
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
        </Inset>
        <SectionHeader title="アイコン" />
        <Inset>
          <View style={wrap}>
            {iconNames().map((name) => (
              <Icon name={name} />
            ))}
          </View>
        </Inset>
      </PageScroll>
      <Sheet
        title="シート"
        open={sheet()}
        onClose={() => sheet.set(false)}
        footer={<Button label="終わる" onPress={() => sheet.set(false)} />}
      >
        <Inset>
          <Txt>中身</Txt>
        </Inset>
      </Sheet>
    </AppPage>
  );
}
