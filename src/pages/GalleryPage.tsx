import { colorScheme, Scroll, setColorScheme, signal, untracked, View, type ViewStyle } from "nsh";
import {
  Button,
  CheckRow,
  confirmAction,
  EmptyState,
  Field,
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
  ProgressBar,
  RadioRows,
  ReadButton,
  row,
  screen,
  SelectField,
  SliderRow,
  space,
  Stat,
  SwitchRow,
  Tabs,
  toast,
  Txt,
} from "novelty-ui";
import { AppPage } from "../components/AppPage";
import { settings } from "../store";

const KINDS = ["small", "body", "title", "headline", "prose"] as const;

const styles = {
  group: { gap: space.md, paddingHorizontal: space.page } satisfies ViewStyle,
  wrap: {
    ...row,
    flexWrap: "wrap",
    gap: space.md,
    paddingHorizontal: space.page,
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
  const choices = ["a", "b", "c"].map((value) => ({ value, title: `項目 ${value}` }));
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
          <ListGroup title="文字">
            <View style={styles.group}>
              {KINDS.map((kind) => (
                <Txt kind={kind}>{`${kind} 吾輩は猫である`}</Txt>
              ))}
              <Txt tone="muted">muted 薄い文字</Txt>
              <Txt tone="destructive">destructive 消す、失敗</Txt>
            </View>
          </ListGroup>
          <ListGroup title="押す">
            <ReadButton label="続きから読む" episode="第1話" onPress={none} />
            <View style={[styles.wrap, { paddingTop: space.md }]}>
              <Button label="primary" onPress={none} />
              <Button label="outline" variant="outline" onPress={none} />
              <Button label="text" variant="text" onPress={none} />
              <Button label="無効" disabled onPress={none} />
              <IconButton icon="magnifyingGlass" label="検索" onPress={none} />
              <IconButton icon="slidersHorizontal" label="絞り込み中" on onPress={none} />
            </View>
          </ListGroup>
          <ListGroup title="書く、選ぶ">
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
              <CheckRow
                label="チェック"
                checked={on()}
                onChange={({ checked }) => on.set(checked)}
              />
            </View>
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
            <Notice text="お知らせ" onRetry={none} />
          </ListGroup>
          <ListGroup title="状態">
            <View style={styles.group}>
              <ProgressBar value={amount()} label="進み具合" />
              <Loading />
              <EmptyState icon="books" title="何もありません" description="説明" />
            </View>
            <View style={styles.wrap}>
              <Button label="通知" variant="outline" onPress={() => toast("保存しました")} />
              <Button
                label="確認"
                variant="outline"
                onPress={() => {
                  void confirmAction({
                    title: "確認",
                    description: "実行しますか？",
                    confirmLabel: "実行",
                  });
                }}
              />
            </View>
          </ListGroup>
          <ListGroup title="アイコン">
            <View style={styles.wrap}>
              {iconNames().map((name) => (
                <Icon name={name} />
              ))}
            </View>
          </ListGroup>
        </View>
      </Scroll>
    </AppPage>
  );
}
