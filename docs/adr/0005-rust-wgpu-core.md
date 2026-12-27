# ADR-0005: Flutter をやめ、Rust コア + wgpu レンダラへ移行する

- ステータス: 採択（シェルと言語構成・レンダラは ADR-0006 で上書き）
- 日付: 2026-12-17
- 関連: #328、`crates/`、`lean/`、`packages/tategaki`、`docs/migration/to-nsh.yaml`

## 背景

本文の組版は既に自前で持っている。`packages/tategaki` は約 9,800 行の
レイアウト・計測・描画コードで、文字クラス・禁則・アキ・ルビ・傍点・
ページ分割を自前実装している。Flutter 側が担っているのは残り 3 つだけだった。

1. 字形ラスタライズ(`TextPainter` + `FontFeature('vert')`)
2. 2D 描画(`CustomPaint` / `Picture`)
3. 5 OS のシェル(ビルド・署名・ストア提出・IME・a11y・ライフサイクル)

にもかかわらず、Flutter は Skia/Impeller のテキストスタックと Dart VM・
Widget 制約系を間に挟む。自前レイアウトの出力を glyph として貼るだけの
下請けに、3 層のフレームワークを通る合理性は薄い。さらに縦組みの字形と
テキスト選択/アクセシビリティはプラットフォームの支援が無く、Flutter でも
自前描画の代償を既に払っている。

組版ルールの正は `lean/` にある(ADR ではなく Lean の仕様)。`lake exe vectors`
が inline/ruby の適合ケースを JSON で出力するので、実装言語に依存せず
差分的に検証できる。つまり**エンジンはどの言語・どのホストにも持ち運べる**。

## 決定

1. **Rust ワークスペースを `crates/` に置く。**
   - `tategaki-core`: 依存なしの純粋ルール(Lean の `Jlreq.Inline` / `App.Ruby` /
     `Jlreq.Class` の移植 + 縦書きレイアウト → `Placement` 列)
   - `tategaki-render`: `rustybuzz`(TTB + `vert`) + `swash`(ラスタライズ)+
     グリフアトラス + wgpu レンダラ

2. **Vello は使わない。** 読書画面に要るのはテクスチャ付き四角と角丸矩形だけ。
   wgpu のパイプラインは 2 本に固定する。
   - glyph: インスタンス四角、アトラスの coverage を `textureLoad`
   - rect: SDF 角丸矩形
   Vello は desktop で検証されており mobile GPU での実績が薄い。compute
   ベースのパス塗りをモバイル GPU 向けに調整する仕事を増やさない。

3. **モバイルファースト。** 次のスライスで iOS(UIKit ホスト)と Android
   (android-activity + wgpu)を追加する。デスクトップは二の次(winit を
   1 ウィンドウ足すだけ)。

4. **Lean が oracle。** `crates/tategaki-core/tests/fixtures/lean_vectors.json`
   に `lake exe vectors` の出力を固定し、Rust の inline/ruby 抽出を差分テスト
   する。文字クラス・禁則・アキは Lean の定理に対応する性質テストを持ちます
   (＝`lean/Jlreq/Class.lean` の `can_break` / `aki` と同じ結果)。

5. **フォントは OS から実行時ロード。** リポジトリに同梱しない。テストは
   `fc-match "Noto Serif CJK JP"` で探し、無ければスキップする。

6. **入力まわりはネイティブの部品を使う。** 検索欄・設定をカスタム描画面に
   自前実装しない(将来のホストは UITextField / EditText を重ねる)。
   カスタム描画するのは読書画面から始める。

7. **視覚回帰の CI golden 画像は作らない。** 確定するのは Lean vectors との
   差分と描画コマンド列(コマンド列は GPU なしで決定的)。GPU 経路は
   `render_page` の実機出力(オフスクリーン PNG)と目視で確認する。
   スクショ比較が消えて視覚退行は人手検出になるリスクは受け入れる。

8. **全クレート `no_std`。** `tategaki-core` は `#![no_std]` + `alloc` で
   依存なし。`tategaki-render` も `#![no_std]` + `alloc` で、シェーピング
   (`rustybuzz`)、ラスタライズ (`swash` + `libm`)、アトラス、Scene 生成、
   wgpu レンダラ、PNG エンコードまで `std` を要さない。wgpu は
   `default-features = false` + バックエンド feature、async の解決は
   `Waker::noop()` の spin `block_on`、読み戻しは `Arc<AtomicBool>` +
   `Device::poll(wait_indefinitely)`、PNG は `miniz_oxide` + 自前 CRC32
   (約 90 行)。`std` を使うのは `render_page` バイナリ(フォントファイル
   読込・fc-match・ファイル書き出し)とテストだけ。
   理由: 組み込み先に `std` を要求しない。`unsafe_code = "forbid"` のまま
   行ける。

9. **リントはワークスペースの `[workspace.lints]` を全クレートに適用する。**
   `warnings = "deny"`, `unsafe_code = "forbid"`, clippy all/pedantic deny,
   nursery/cargo warn。仮想マニフェストでは `[lints]` ではなく
   `[workspace.lints]` に置く。各クレートは `[lints] workspace = true` を持つ。
   ただし `multiple_crate_versions` だけは wgpu/png/swash の推移的重複が
   解消できないため allow。

10. **Flutter アプリはホストが揃うまで残す。** 段階移行であり、最終スライスで
   `lib/` / `packages/tategaki` を削除する(台帳 `docs/migration/to-nsh.yaml`)。

## 帰結

このスライスで `cargo test` と `cargo run -p tategaki-render --bin render_page`
が通るまで。実機(この環境は Linux / RADV)で縦書き・ルビ付きの 1 ページが
PNG に出る。アダプタが無い環境では GPU テストはスキップする。

- `＃base《mark》` は傍点のための Rust 側の記法拡張で、Lean 仕様
  (`lean/Jlreq/Inline.lean`) への反映はまだ。差分行テストのベクタは
  この記法を含まないので既存の適合は壊れていない。
- 残り(台帳参照): 縦中横/回転(UTR #50)、行の調整(JLREQ §3.8)、
  付録 B〜E の転記、Hybrid 内容モデルの Lean 化、iOS/Android ホスト、
  DB 層、設定/本棚/検索 UI、デスクトップ、Flutter 削除。
- 自前描画本文のテキスト選択・a11y は失われるが、現行の `tategaki`
  (CustomPaint)でも同じなので退行ではない。

## 代替案

- **Flutter 続投 + エンジンだけ Rust 化**: シェルは無傷で一番安いが、
  Skia/Impeller の層と Flutter の破壊的変更には付き合い続ける。
- **NSH**: テキストをプラットフォームに預ける設計なので、プラットフォームの
  縦組みが無い Android/Windows では結局自前描画になる。mobile の実績も薄い。
- **Makepad**: Rust 自前描画で mobile 対応だが、日本語縦組みは自前で、
  薄いホスト 2 個を自分で持つより優位が無い。
- **各 OS ネイティブ描画(CoreText/Pango/Canvas)**: 品質は高いが、
  禁則・ルビの実装が 2〜4 本に分かれる。Lean を oracle にしても保守が倍。
