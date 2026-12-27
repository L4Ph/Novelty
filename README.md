# Novelty

「小説家になろう」「カクヨム」を読むためにゼロから設計した、縦書き小説ビューアーです。

オフラインファーストで、縦書き表示・高度な検索・ランキング・バックアップに対応しています。

Native Shell (NSH) の TSX + Rust（mixed）アプリとして書き換え中です（iOS / Android 対象）。

## 主な機能

- **縦書き／横書き**: 日本語小説に最適化した縦書き表示。フォント・行間・文字サイズを調整できます
- **オフライン閲覧**: 一度ダウンロードした作品は、通信環境がなくても読めます
- **作品探索**: なろう・カクヨムのランキング切り替えと、条件を指定した検索
- **データ管理**: ライブラリや閲覧履歴のバックアップと復元

## 対応サイト

小説家になろう / カクヨム（`NovelSource` による抽象化で、サイト追加に対応しています）

## 開発

```bash
mise install
mise run run      # アプリ起動 (nsh run)
mise run check    # cargo fmt + clippy
mise run test     # cargo test --workspace
mise run lean     # Lean 仕様のビルド
```

## 構成

- `App.tsx`, `src/`: NSH アプリの UI（TSX）
- `ext/novelty-native`: Rust nshm（組版を TSX に公開）
- `crates/tategaki-core`: 縦書き組版ルール（no_std）
- `lean/`: 組版ルールの仕様（Lean 4）
- `docs/`: ADR・移行台帳・調査メモ

## ライセンス

- [PolyForm Strict 1.0.0](./LICENSE)
- 同梱フォント（`assets/fonts/`）: [SIL Open Font License 1.1](./assets/fonts/OFL.txt)

## 不具合報告・要望

[Issue](https://github.com/L4Ph/Novelty/issues) にて受け付けています（プルリクエストは受け付けていません）。

---

「小説家になろう」は株式会社ヒナプロジェクトの登録商標です。

「カクヨム」は株式会社KADOKAWAのサービスです。

本アプリは各社とは無関係の非公式クライアントアプリです。
