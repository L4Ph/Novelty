import 'package:flutter/painting.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tategaki/src/layout/tategaki_layout.dart';
import 'package:tategaki/tategaki.dart';

String _text(TategakiElement e) => switch (e) {
  TategakiChar(:final char) => char,
  TategakiTcy(:final text) => text,
  TategakiRotated(:final text) => text,
  TategakiNewLine() => '',
  TategakiRuby(:final base) => base,
  TategakiKenten(:final base) => base,
};

void main() {
  // 行末の閉じ括弧・句読点が列から消えないことを固定する。
  // 折り返し（追込み・送り出し）の境界で要素が落ちる回帰を検出する。
  test('折り返しで要素が欠落しない', () {
    const style = TextStyle(fontSize: 16, height: 1.5);
    const chars = ['あ', 'い', '「', '」', '。', '、', 'ー', 'a', '1'];
    for (var height = 1; height <= 5; height++) {
      for (var len = 1; len <= 12; len++) {
        for (final tail in chars) {
          final text = '${'あ' * len}$tail';
          final elements = TategakiParser.parse(text);
          final expected = elements.map(_text).join();
          final metrics = TategakiLayout.calculate(
            elements: elements,
            maxHeight: 16.0 * height,
            textStyle: style,
          );
          final got = [
            for (final column in metrics.columns)
              for (final placed in column.placedItems)
                _text(placed.item.element),
          ].join();
          expect(got, expected, reason: 'height=$height text=$text');
        }
      }
    }
  });
}
