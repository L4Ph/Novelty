import 'package:narou_parser/narou_parser.dart';
import 'package:test/test.dart';

void main() {
  group('parseNovelContent', () {
    test('基本的なHTMLを正しくパースできるか', () {
      const html = '''
<p>
これはテストです。
<ruby><rb>山田</rb><rt>やまだ</rt></ruby>太郎。
<br>
改行も入ります。
</p>
''';
      final result = parseNovelContent(html);

      expect(result, hasLength(6));
      expect(
        result[0],
        isA<PlainText>().having((e) => e.text, 'text', 'これはテストです。'),
      );
      expect(
        result[1],
        isA<RubyText>()
            .having((e) => e.base, 'base', '山田')
            .having((e) => e.ruby, 'ruby', 'やまだ'),
      );
      expect(
        result[2],
        isA<PlainText>().having((e) => e.text, 'text', '太郎。'),
      );
      expect(result[3], isA<NewLine>());
      expect(
        result[4],
        isA<PlainText>().having((e) => e.text, 'text', '改行も入ります。'),
      );
      expect(result[5], isA<NewLine>());
    });

    test('空のHTMLを渡した場合に空のリストを返すか', () {
      const html = '';
      final result = parseNovelContent(html);
      expect(result, isEmpty);
    });

    test('複雑なルビタグが混在している場合', () {
      const html = '''
<p>
<ruby><rb>漢字</rb><rt>かんじ</rt></ruby>と<ruby><rb>単語</rb><rt>たんご</rt></ruby>が混在する文章。
</p>
''';
      final result = parseNovelContent(html);

      expect(result, hasLength(5));
      expect(
        result[0],
        isA<RubyText>().having((e) => e.base, 'base', '漢字'),
      );
      expect(result[1], isA<PlainText>().having((e) => e.text, 'text', 'と'));
      expect(
        result[2],
        isA<RubyText>().having((e) => e.base, 'base', '単語'),
      );
      expect(
        result[3],
        isA<PlainText>().having((e) => e.text, 'text', 'が混在する文章。'),
      );
      expect(result[4], isA<NewLine>());
    });

    test('点のみのルビは傍点(Kenten)としてパースされる', () {
      const html =
          '<p><ruby><rb>前</rb><rp>(</rp><rt>・</rt><rp>)</rp></ruby>世。</p>';
      final result = parseNovelContent(html);

      expect(result, hasLength(3));
      expect(
        result[0],
        isA<Kenten>()
            .having((e) => e.base, 'base', '前')
            .having((e) => e.mark, 'mark', '・'),
      );
      expect(
        result[1],
        isA<PlainText>().having((e) => e.text, 'text', '世。'),
      );
      expect(result[2], isA<NewLine>());
    });

    test('親文字と同数の点ルビはまとめて傍点になる', () {
      const html = '<p><ruby>重要<rp>(</rp><rt>・・</rt><rp>)</rp></ruby>だ。</p>';
      final result = parseNovelContent(html);

      expect(
        result[0],
        isA<Kenten>()
            .having((e) => e.base, 'base', '重要')
            .having((e) => e.mark, 'mark', '・'),
      );
    });

    test('点の数が親文字数と一致しないルビは通常ルビのまま', () {
      const html = '<p><ruby>天才<rp>(</rp><rt>・</rt><rp>)</rp></ruby>だ。</p>';
      final result = parseNovelContent(html);

      expect(result[0], isA<RubyText>());
    });

    test('rpタグとrbタグなしのrubyを正しくパースできるか', () {
      const html = '<p><ruby>解放<rp>(</rp><rt>リリース</rt><rp>)</rp></ruby>する。</p>';
      final result = parseNovelContent(html);

      expect(result, hasLength(3));
      expect(
        result[0],
        isA<RubyText>()
            .having((e) => e.base, 'base', '解放')
            .having((e) => e.ruby, 'ruby', 'リリース'),
      );
      expect(
        result[1],
        isA<PlainText>().having((e) => e.text, 'text', 'する。'),
      );
      expect(result[2], isA<NewLine>());
    });

    test('</rt> が無くても親文字とルビを欠落させない', () {
      final result = parseNovelContent('<p>a<ruby>猫<rt>ねこ</ruby>z</p>');

      expect(result, hasLength(4));
      expect(result[0], isA<PlainText>().having((e) => e.text, 'text', 'a'));
      expect(
        result[1],
        isA<RubyText>()
            .having((e) => e.base, 'base', '猫')
            .having((e) => e.ruby, 'ruby', 'ねこ'),
      );
      expect(result[2], isA<PlainText>().having((e) => e.text, 'text', 'z'));
      expect(result[3], isA<NewLine>());
    });

    test('<rt> が無い場合は親文字を本文として残す', () {
      final result = parseNovelContent('<p>a<ruby><rb>猫</rb></ruby>z</p>');

      expect(result, hasLength(4));
      expect(result[0], isA<PlainText>().having((e) => e.text, 'text', 'a'));
      expect(result[1], isA<PlainText>().having((e) => e.text, 'text', '猫'));
      expect(result[2], isA<PlainText>().having((e) => e.text, 'text', 'z'));
    });

    test('親文字が空でもルビを欠落させない', () {
      final result = parseNovelContent('<p><ruby><rt>ねこ</rt></ruby></p>');

      expect(result, hasLength(2));
      expect(
        result[0],
        isA<RubyText>()
            .having((e) => e.base, 'base', '')
            .having((e) => e.ruby, 'ruby', 'ねこ'),
      );
      expect(result[1], isA<NewLine>());
    });

    test('rt 内のタグは文字だけ残す', () {
      final result = parseNovelContent(
        '<p><ruby>猫<rt><span>ねこ</span></rt></ruby></p>',
      );

      expect(
        result[0],
        isA<RubyText>()
            .having((e) => e.base, 'base', '猫')
            .having((e) => e.ruby, 'ruby', 'ねこ'),
      );
    });
  });
}
