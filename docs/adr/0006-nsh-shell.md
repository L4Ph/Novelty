# ADR-0006: シェルを Native Shell (NSH) にし、フルで書き換える

- ステータス: 採択
- 日付: 2026-12-28
- 関連: ADR-0005、#328、`ext/novelty-native`、`crates/tategaki-core`、`docs/migration/to-nsh.yaml`

## 背景

ADR-0005 で Flutter をやめ Rust コア + wgpu レンダラへ移行することを決めたが、
残る「5 OS のシェル」を自前で持つか、既存フレームワークに乗るかは決めていなかった。
ADR-0005 の代替案では NSH を「テキストをプラットフォームに預ける設計なので、
縦組みが無い Android/Windows では結局自前描画になる」として落とした。
しかし本文は自前描画に振り切っており、NSH には Canvas と native component があるので
その理由は当てはまらない。

NSH は v0.11.1（2026-12-26）、Apache-2.0。iOS/Android/macOS/Windows/Linux/Web を
1本でカバーし、ネイティブビュー・日本語 IME・アクセシビリティをプラットフォームに
任せられる。デスクトップは不要と判断したので、要るのは iOS と Android だけ。

## 決定

1. **シェルは NSH。** アプリ全体を NSH でフル書き換えする（段階移行ではなく
   新しいアプリとして作る）。対象は iOS と Android（デスクトップは対象外）。
2. **構成は TSX + Rust の mixed。** UI・画面・状態は TSX（`App.tsx` / `src/`）、
   組版・パーサー・DB など重い処理は `ext/` の nshm クレートに置く。
   ルートは TSX プロジェクトにし、Rust は `ext/novelty-native` にまとめる。
3. **リーダーは NSH の `Canvas` で描く。** `crates/tategaki-core` の `Placement`
   （`center_x` / `top_y` / `size`）を TSX に返し、`fillText` で1グリフずつ描く。
   wgpu レンダラ（旧 `crates/tategaki-render`）は一旦使わない（旧ブランチ
   `origin/feat/native-rust-wgpu-core` に残す）。NSH の `TextView` は横書きの
   文書レンダラで縦組み・ルビ・傍点・禁則に対応しないため使わない。
4. **`tategaki-core` はそのまま使う。** Lean の仕様を oracle にした組版ルール
   （inline/ruby/傍点/禁則/アキ/ページ分割）は `ext/novelty-native` の path 依存。
5. **本文以外の画面は NSH のネイティブビューと標準部品に乗せる。** 本棚・検索・設定・
   一覧・ダイアログ・ナビゲーション。日本語 IME とアクセシビリティはプラットフォームの
   ものを使う。本文はカスタム描画のままなので、選択/a11y の欠落は退行ではない
   （ADR-0005 と同じ）。
6. **DB は Rust 側で SQLite を読み書きする。** 既存ユーザーを引き継ぐなら schema v20 を
   読む。Flutter 版は書き換え完了まで機能追加を止め、バグ修正のみ。
7. **NSH のバージョンを固定する。** v0.11 系は若く API が動く前提。追随は移行完了後に
   まとめる。nightly は追わない。
8. **状態とテーマの置き場所を決める。** アプリ全体の状態は `src/store.ts` の
   プライベート signal + accessor/mutator、画面固有は各ページのローカル signal。
   見た目は `theme.json` のセマンティックトークンと `src/ui/theme.ts` の `style` ヘルパー
   で書き、画面コードに raw hex や Tailwind クラスを書かない。
9. **DB の SQL は Reylo で書く。** `ext/novelty-native` のクエリは
   `#[reylo::sql(...)]` の型付きクエリモジュールとして `reylo/schema.sql`（schema v20）と
   開発用 SQLite（`scripts/reylo-dev-db.py` で生成）からコンパイル時に検査する。
   `ext/novelty-native` は `content/` `parser/` `sites/` `tategaki/` `db/` `platform/`
   に分割する。

## 帰結

- 消えるもの: Flutter/Dart アプリ全体（`lib/`、Dart の `packages/`、drift、
  `tiny_router` / `tiny_state` など）。
- 残るもの: Lean 仕様、`crates/tategaki-core`、DB schema とデータ、各サイトの取得ルール。
- Dart のテスト（95ファイル・約2.2万行）は全部移植しない。振る舞いを固定するものだけ
  選んで Rust 側へ移す。
- リスク: NSH は v0.11.1・2.5ヶ月のプロジェクトで、書き換え中に破壊的変更が来る前提。
  Canvas は1グリフずつ `fillText` するため、ページめくりや長文で重ければ wgpu
  native component に戻す（`tategaki-core` のレイアウトは共通なので描画だけ差し替え）。

## 代替案

- **NSH の Rust アプリ（QuickJS なし）**: 言語は Rust 一本になるが、NSH の UI は TSX が
  主戦場で、画面の反復が再ビルドになり遅い。mixed なら重い部分だけ Rust に置ける。
- **wgpu の native component**: 制御と性能は最強だが、NSH の Canvas で足りるなら
  ネイティブの糊と wgpu サーフェスを持たなくて済む。重くなったら戻す。
- **NitroUI**: React + ネイティブビュー。iOS/Android のみ（デスクトップ不要なので許容）。
  だが Rust コアは Nitro module 経由の二級市民になり、JS ランタイムを抱える。
- **Exact (`expo/exact`)**: Rust ベース + GPU 内蔵で思想は近いが、early preview で
  Android は "ready to try"。Contract という独自言語と独自 scene/store を丸ごと
  抱えることになる。
- **Lynx**: 成熟しているが自前レンダラ + CSS/React モデルで、Flutter から逃げた理由に
  戻る。
