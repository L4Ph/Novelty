# ADR-0005: Rust コア + wgpu レンダラへ移行する(第1スライス)

- ステータス: 採択
- 日付: 2026-12-17
- 関連: #328、`native/`、`docs/migration/to-wgpu.yaml`、`lean/`

## 背景

現在の縦書き描画は Flutter の `CustomPainter` と Skia/Impeller のテキストスタックに依存している。組版ルールの正は `lean/Jlreq` と `lean/App` にあり、Dart 側に実装が重複している。モバイルファースト(iOS/Android)の縦書きリーダーを自前描画へ移すため、第 1 スライスとして Rust コアと wgpu レンダラを同一リポジトリに新設する。

## 決定

1. **`native/` に Cargo workspace を置く。** 正は Lean のまま保ち、UI は Flutter のまま段階移行できる。第 1 スライスは `tategaki-core`(組版コア)と `tategaki-render`(wgpu レンダラ)の 2 crate。
2. **`tategaki-core` は Lean の Rust ミラーとする。**
   - `parse_inline` / `extract_ruby` は `lake exe vectors` の inline/ruby 全ケースをフィクスチャ(`native/tategaki-core/tests/fixtures/lean_vectors.json`)として差分比較する。
   - JLREQ の 30 文字クラス、行頭・行末禁則、分割禁止、アキ(em の 8 分の 1 単位)を `lean/Jlreq/Class.lean` と同じ規則で実装し、Lean 定理に対応する性質テストを持つ。
   - 縦書きレイアウト(右から左の段組み、ルビ、禁則、em グリッド)はフォント非依存の `DrawCommand` 列を返す。
3. **Vello は使わず wgpu を直接使う。** パイプラインは glyph(インスタンス四角 + グリフアトラス)と rect(SDF 角丸)の 2 本だけ。モバイル GPU での実績が薄い Vello を避け、シェーダを小さく保つ。
4. **フォントは OS から実行時ロードする。** リポジトリに同梱しない。テストは `fc-match` で Noto Serif CJK JP を探し、無ければスキップする。wgpu アダプタが無い環境では GPU テストをスキップする。
5. **テストは Lean vectors 差分、コマンド列の決定的検証、オフスクリーン GPU のインク検証のみ。** CI golden 画像は作らない。
6. **縦書き編集・IME はカスタム描画面に自前実装しない。** 次スライス以降でネイティブ入力部品を重ねる。

## 帰結

- Lean vectors フィクスチャと Rust の差分テストにより、組版ルールの正と実装の乖離を検知できる。
- レンダラはテクスチャとコマンド列だけに依存し、`render_page` バイナリで 1 ページを PNG 出力できる。
- 残項目(iOS/Android ホストシェル、Flutter アプリ削除、DB 層、設定/本棚/検索 UI、デスクトップシェル、CI golden 画像など)は `docs/migration/to-wgpu.yaml` の台帳に記録する。
- 実行環境に Vulkan/GL アダプタや Noto Serif CJK JP が無い場合、GPU テストとライブ出力はスキップされる。実機検証は別途必要。

## 代替案

- **Vello を使う**: パイプラインと依存が増え、モバイル GPU での実績が薄い。
- **Flutter のまま Dart で組版を修正する**: Lean の正と二重実装のままで、描画スタックの置き換えにならない。
- **C++ や Swift/Kotlin でコアを書く**: モバイルシェルごとに実装が分かれ、wgpu と Lean フィクスチャの共有が難しい。
