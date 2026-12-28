import { Scroll, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { RadioRow } from "../ui/RadioRow";
import { SliderRow } from "../ui/SliderRow";
import { ListGroup } from "../ui/Surface";
import { SwitchRow } from "../ui/SwitchRow";
import { color, screen, space, type } from "../ui/theme";
import { commitSetting, previewSetting, settings, updateSetting } from "../store";

export function ReaderSettingsPage() {
  const s = () => settings();
  const minLineHeight = () =>
    s().isRubyEnabled ? data.MIN_LINE_HEIGHT_WITH_RUBY : data.MIN_LINE_HEIGHT_WITHOUT_RUBY;

  return (
    <AppPage title="閲覧設定">
      <Scroll style={screen()}>
        <View
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom) + 32px)",
          }}
        >
          <ListGroup title="文字と行間">
            <SliderRow
              label="文字サイズ"
              value={s().fontSize}
              min={10}
              max={30}
              step={0.5}
              format={(v) => v.toFixed(1)}
              onChange={(v) => previewSetting("fontSize", v)}
              onChangeEnd={() => {
                void commitSetting("fontSize");
              }}
            />
            <SliderRow
              label="行間"
              value={s().lineHeight}
              min={minLineHeight()}
              max={3}
              step={0.1}
              format={(v) => v.toFixed(1)}
              onChange={(v) => previewSetting("lineHeight", v)}
              onChangeEnd={() => {
                void commitSetting("lineHeight");
              }}
            />
            {s().isRubyEnabled && s().lineHeight < data.MIN_LINE_HEIGHT_WITH_RUBY ? (
              <Text
                role="alert"
                style={{
                  ...type.caption,
                  paddingHorizontal: space.lg,
                  paddingVertical: space.sm,
                  color: color.destructive(),
                }}
              >
                ルビが重なる可能性があります
              </Text>
            ) : null}
          </ListGroup>
          <ListGroup title="組版">
            <SwitchRow
              title="縦書き"
              checked={s().isVertical}
              onChange={(checked) => {
                void updateSetting("isVertical", checked);
              }}
            />
            {s().isVertical ? (
              <SwitchRow
                title="ページ送り"
                subtitle="オフにすると縦スクロールで読みます"
                checked={s().isPageFlip}
                onChange={(checked) => {
                  void updateSetting("isPageFlip", checked);
                }}
              />
            ) : null}
            <SwitchRow
              title="ルビを表示"
              subtitle="オフにすると行間をより小さく設定できます"
              checked={s().isRubyEnabled}
              onChange={(checked) => {
                void updateSetting("isRubyEnabled", checked);
              }}
            />
          </ListGroup>
        </View>
      </Scroll>
    </AppPage>
  );
}

export function AppearanceSettingsPage() {
  const modes: { value: string; title: string; description: string }[] = [
    {
      value: "system",
      title: "システム設定に従う",
      description: "端末の外観に合わせて切り替えます",
    },
    { value: "light", title: "ライト", description: "明るい紙面のテーマ" },
    { value: "dark", title: "ダーク", description: "暗い場所向けのテーマ" },
  ];
  return (
    <AppPage title="表示設定">
      <View style={screen()}>
        <ListGroup title="テーマ">
          <RadioRow
            label="テーマ"
            options={modes}
            value={settings().themeMode}
            onChange={(value) => {
              void updateSetting("themeMode", value as data.Settings["themeMode"]);
            }}
          />
        </ListGroup>
      </View>
    </AppPage>
  );
}
