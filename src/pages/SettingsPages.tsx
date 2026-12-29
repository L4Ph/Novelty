import { Scroll, View } from "nsh";
import { ListGroup, pageEnd, RadioRows, screen, SliderRow, SwitchRow } from "novelty-ui";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { commitSettings, previewSetting, settings, updateSetting } from "../store";

export function ReaderSettingsPage() {
  const s = () => settings();
  const minLineHeight = () =>
    s().isRubyEnabled ? data.MIN_LINE_HEIGHT_WITH_RUBY : data.MIN_LINE_HEIGHT_WITHOUT_RUBY;

  return (
    <AppPage title="閲覧設定">
      <Scroll style={screen()}>
        <View style={pageEnd}>
          <ListGroup title="文字と行間">
            <SliderRow
              label="文字サイズ"
              value={s().fontSize}
              min={10}
              max={30}
              step={0.5}
              digits={1}
              onChange={({ value }) => previewSetting("fontSize", value)}
              onChangeEnd={() => {
                void commitSettings();
              }}
            />
            <SliderRow
              label="行間"
              value={s().lineHeight}
              min={minLineHeight()}
              max={3}
              step={0.1}
              digits={1}
              onChange={({ value }) => previewSetting("lineHeight", value)}
              onChangeEnd={() => {
                void commitSettings();
              }}
            />
          </ListGroup>
          <ListGroup title="組版">
            <SwitchRow
              title="縦書き"
              checked={s().isVertical}
              onChange={({ checked }) => {
                void updateSetting("isVertical", checked);
              }}
            />
            {s().isVertical ? (
              <SwitchRow
                title="ページ送り"
                subtitle="オフにすると横にスクロールして読みます"
                checked={s().isPageFlip}
                onChange={({ checked }) => {
                  void updateSetting("isPageFlip", checked);
                }}
              />
            ) : null}
            <SwitchRow
              title="ルビを表示"
              subtitle="オフにすると行間をより小さく設定できます"
              checked={s().isRubyEnabled}
              onChange={({ checked }) => {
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
  const modes = [
    {
      value: "system",
      title: "システム設定に従う",
      description: "端末の外観に合わせて切り替えます",
    },
    { value: "light", title: "ライト", description: "明るい紙面のテーマ" },
    { value: "dark", title: "ダーク", description: "暗い場所向けのテーマ" },
  ] as const;
  return (
    <AppPage title="表示設定">
      <View style={screen()}>
        <ListGroup title="テーマ">
          <RadioRows
            label="テーマ"
            options={modes}
            value={settings().themeMode}
            onChange={({ value }) => {
              void updateSetting("themeMode", value);
            }}
          />
        </ListGroup>
      </View>
    </AppPage>
  );
}
