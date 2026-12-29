import { Icon } from "nsh-icon";
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowsClockwise,
  BookOpen,
  Books,
  BooksFill,
  CaretDown,
  CaretRight,
  Check,
  ClockCounterClockwise,
  ClockCounterClockwiseFill,
  CloudSlash,
  Compass,
  CompassFill,
  Copy,
  Database,
  DotsThreeCircle,
  DotsThreeCircleFill,
  DownloadSimple,
  GearSix,
  Heart,
  HeartFill,
  Info,
  MagnifyingGlass,
  SlidersHorizontal,
  Sun,
  Trash,
  WarningCircle,
  X,
} from "nsh-icon-phosphor";
import { colorScheme, Scroll, setColorScheme, signal, untracked, View, type ViewStyle } from "nsh";
import { AppPage } from "../components/AppPage";
import { ReadButton } from "../components/ReadButton";
import { Button, IconButton } from "../ui/Button";
import { CheckRow } from "../ui/CheckRow";
import { confirmAction } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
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
import { iconSize, tint, pageEnd, row, screen, space, type } from "../ui/theme";
import { toast } from "../ui/toasts";
import { settings } from "../store";

const ICONS = [
  ArrowLeft,
  ArrowSquareOut,
  ArrowsClockwise,
  BookOpen,
  Books,
  BooksFill,
  CaretDown,
  CaretRight,
  Check,
  ClockCounterClockwise,
  ClockCounterClockwiseFill,
  CloudSlash,
  Compass,
  CompassFill,
  Copy,
  Database,
  DotsThreeCircle,
  DotsThreeCircleFill,
  DownloadSimple,
  GearSix,
  Heart,
  HeartFill,
  Info,
  MagnifyingGlass,
  SlidersHorizontal,
  Sun,
  Trash,
  WarningCircle,
  X,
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
              <IconButton icon={MagnifyingGlass} label="検索" onPress={none} />
              <IconButton icon={SlidersHorizontal} label="絞り込み中" on onPress={none} />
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
            <HoldMenu
              title="行の名前"
              trigger={<ListItem title="長押しで開く" icon={BookOpen} onPress={none} />}
            >
              <MenuItem label="保存" icon={DownloadSimple} onSelect={none} />
              <MenuItem label="削除" icon={Trash} destructive onSelect={none} />
            </HoldMenu>
            <ListItem title="外へ" subtitle="説明" external onPress={none} />
            <Stat label="数" value="5" />
            <Notice text="お知らせ" retry={none} />
          </ListGroup>
          <ListGroup title="状態">
            <View style={styles.group}>
              <ProgressBar value={amount()} label="進み具合" />
              <Loading />
              <EmptyState icon={Books} title="何もありません" description="説明" />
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
              {ICONS.map((icon) => (
                <Icon icon={icon} size={iconSize.md} style={tint()} />
              ))}
            </View>
          </ListGroup>
        </View>
      </Scroll>
    </AppPage>
  );
}
