import { Scroll, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { RadioRow } from "../ui/RadioRow";
import { SliderRow } from "../ui/SliderRow";
import { SwitchRow } from "../ui/SwitchRow";
import { color, screen } from "../ui/theme";
import { settings, updateSetting } from "../store";

export function ReaderSettingsPage() {
  const s = () => settings();
  const minLineHeight = () =>
    s().isRubyEnabled ? data.MIN_LINE_HEIGHT_WITH_RUBY : data.MIN_LINE_HEIGHT_WITHOUT_RUBY;

  return (
    <AppPage title="閲覧設定">
      <Scroll style={screen()}>
        <View style={{ paddingVertical: 8, paddingBottom: 32 }}>
          <SliderRow
            label="文字サイズ"
            value={s().fontSize}
            min={10}
            max={30}
            step={0.5}
            format={(v) => v.toFixed(1)}
            onChange={(v) => {
              void updateSetting("fontSize", v);
            }}
          />
          <SliderRow
            label="行間"
            value={s().lineHeight}
            min={minLineHeight()}
            max={3}
            step={0.1}
            format={(v) => v.toFixed(1)}
            onChange={(v) => {
              void updateSetting("lineHeight", v);
            }}
          />
          {s().isRubyEnabled && s().lineHeight < data.MIN_LINE_HEIGHT_WITH_RUBY ? (
            <Text style={{ paddingHorizontal: 16, fontSize: 12, color: color.destructive() }}>
              ルビが重なる可能性があります
            </Text>
          ) : null}
          <View style={{ height: 12 }} />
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
        </View>
      </Scroll>
    </AppPage>
  );
}

export function AppearanceSettingsPage() {
  const modes: { value: string; title: string }[] = [
    { value: "system", title: "システム設定に従う" },
    { value: "light", title: "ライト" },
    { value: "dark", title: "ダーク" },
  ];
  return (
    <AppPage title="表示設定">
      <View style={{ ...screen(), paddingTop: 8 }}>
        <Text
          role="header"
          style={{
            paddingHorizontal: 16,
            paddingVertical: 8,
            fontSize: 13,
            fontWeight: 700,
            color: color.mutedFg(),
          }}
        >
          テーマ
        </Text>
        <RadioRow
          label="テーマ"
          options={modes}
          value={settings().themeMode}
          onChange={(value) => {
            void updateSetting("themeMode", value as data.Settings["themeMode"]);
          }}
        />
      </View>
    </AppPage>
  );
}
