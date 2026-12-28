import { colorScheme, Scroll, setColorScheme, signal, untracked, View, type ViewStyle } from "nsh";
import { AppPage } from "../components/AppPage";
import { ReadButton } from "../components/ReadButton";
import { Button, IconButton } from "../ui/Button";
import { CheckRow } from "../ui/CheckRow";
import { confirmAction } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { Icon, type IconName } from "../ui/Icon";
import { Loading } from "../ui/Loading";
import { HoldMenu, MenuItem } from "../ui/Menu";
import { ProgressBar } from "../ui/ProgressBar";
import { RadioRows } from "../ui/RadioRow";
import { ListGroup, ListItem, Notice, Stat } from "../ui/Rows";
import { SelectField } from "../ui/SelectField";
import { SliderRow } from "../ui/SliderRow";
import { SwitchRow } from "../ui/SwitchRow";
import { Tabs } from "../ui/Tabs";
import { Txt } from "../ui/Txt";
import { pageEnd, row, screen, space, type } from "../ui/theme";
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

const styles = {
  group: { gap: space.md, paddingHorizontal: space.page } as ViewStyle,
  wrap: { ...row, flexWrap: "wrap", gap: space.md, paddingHorizontal: space.page } as ViewStyle,
};

const none = () => undefined;

/** Every part of src/ui, in both modes. */
export function GalleryPage() {
  const scheme = signal<string>(colorScheme());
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
        onChange={(value) => {
          scheme.set(value);
          setColorScheme(value as "light" | "dark");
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
              {(Object.keys(type) as (keyof typeof type)[]).map((kind) => (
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
              <IconButton icon="search" label="検索" onPress={none} />
              <IconButton icon="sliders-horizontal" label="絞り込み中" on onPress={none} />
            </View>
          </ListGroup>
          <ListGroup title="書く、選ぶ">
            <View style={styles.group}>
              <Field label="入力" value={text()} onChange={text.set} placeholder="書き込む" />
              <SelectField label="選択" value={choice()} onChange={choice.set} items={choices} />
              <CheckRow label="チェック" checked={on()} onChange={on.set} />
            </View>
            <SwitchRow title="スイッチ" subtitle="説明" checked={on()} onChange={on.set} />
            <SwitchRow title="逆" checked={!on()} onChange={(v) => on.set(!v)} />
            <SliderRow
              label="スライダー"
              value={amount()}
              min={0}
              max={100}
              step={1}
              format={String}
              onChange={amount.set}
              onChangeEnd={none}
            />
            <RadioRows label="1つ選ぶ" value={choice()} onChange={choice.set} options={choices} />
          </ListGroup>
          <ListGroup title="行">
            <HoldMenu trigger={<ListItem title="長押しで開く" icon="book-open" onPress={none} />}>
              <MenuItem label="保存" icon="download" onSelect={none} />
              <MenuItem label="削除" icon="trash-2" destructive onSelect={none} />
            </HoldMenu>
            <ListItem title="外へ" subtitle="説明" external onPress={none} />
            <Stat label="数" value="5" />
            <Notice text="お知らせ" retry={none} />
          </ListGroup>
          <ListGroup title="状態">
            <View style={styles.group}>
              <ProgressBar value={amount()} label="進み具合" />
              <Loading />
              <EmptyState icon="library" title="何もありません" description="説明" />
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
              {ICON_NAMES.map((name) => (
                <Icon name={name} />
              ))}
            </View>
          </ListGroup>
        </View>
      </Scroll>
    </AppPage>
  );
}
