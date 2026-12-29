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
    <AppPage title="本文の表示">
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
          <ListGroup title="レイアウト">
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
                subtitle="オフにすると横スクロールになります"
                checked={s().isPageFlip}
                onChange={({ checked }) => {
                  void updateSetting("isPageFlip", checked);
                }}
              />
            ) : null}
            <SwitchRow
              title="ルビを表示"
              subtitle="オフにすると行間をさらに狭くできます"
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
      title: "端末の設定に合わせる",
      description: "端末がダークモードのときは自動で暗くなります",
    },
    { value: "light", title: "ライト", description: "明るい背景に暗い文字" },
    { value: "dark", title: "ダーク", description: "暗い背景に明るい文字" },
  ] as const;
  return (
    <AppPage title="外観">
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
