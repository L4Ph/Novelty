# CONTEXT — Novelty ドメイン用語集

このファイルは、Novelty（小説ビューアー）のドメイン言語を定義する。
エージェント・開発者はこの用語集の語彙を使うこと。

## 用語

### NovelSource（サイト種別）

小説提供サイトを識別する列挙型（`lib/sites/novel_source.dart`）。
`dbId` / `label` / `baseUrl` を保持する。

| enum | dbId | label | baseUrl |
|---|---|---|---|
| `narou` | `narou` | 小説家になろう | `https://ncode.syosetu.com` |
| `kakuyomu` | `kakuyomu` | カクヨム | `https://kakuyomu.jp` |

- **避ける**: 「プロバイダ」を「サイト」と混同しない（本プロジェクトでは両方使うが、コード上の型名は `NovelSource`）。
- DBの `source` カラムは `dbId`（enum名と同一）を保存する。

### workId（サイト共通の作品ID）

`NovelSource` 内で一意な作品ID。なろうはNコード（例: `n1234ab`）、カクヨムは作品ID（例: `16818023211929539879`）。
- DBの複合主キーは `(source, work_id)`。
- なろうの `ncode` フィールドは `workId` と同一値（互換のため保持）。

### episodeIndex（エピソード番号）

カクヨムは19桁のグローバルエピソードIDを持つが、**アプリ内では目次順の連番**（1始まり）で管理する。
モデル上のフィールド名は `Episode.index` / DBは `episode_id`。
- **避ける**: カクヨムのエピソードIDをそのまま `episodeId` として扱わない（URL解決のための `url` として保持）。

### NovelSite（サイト実装）

`NovelSource` ごとの実装（`lib/sites/`）。マスタデータ（`genres` / `rankingTypes`）と
読書コア（`fetchNovelInfo` / `fetchToc` / `fetchEpisode`）、探索（`searchNovels` / `fetchRanking`）を提供する。
レジストリ `novelSiteRegistry`（`Map<NovelSource, NovelSite>`）で管理する。
アプリルートが `AppServices.sites` として配る（テストでは `Scope` に差し替えを入れる）。

- なろうの取得は従来の `ApiService` が担当し、サイト実装（`NarouSite`）はマスタデータのみ保持する。

### genreId（ジャンルID）

サイト共通の**文字列**ジャンルID。なろうは `"101"` 等、カクヨムは `"FANTASY"` 等。
表示名はサイト実装の `GenreMaster` から解決する。
- **避ける**: ジャンルを `int` で扱わない（P1で `genre` → `genreId: String` に一般化済み）。

### マスタデータ（Master Data）

サイト実装がコード定義で提供するジャンル（`GenreMaster`）・ランキング種別（`RankingTypeMaster`）。

### Hybrid（本文キャッシュ形式）

`episode_contents.content` の永続化形式（`lib/database/database.dart:120` の `ContentConverter`、 `packages/novel_parser_core/lib/src/models/hybrid_converter.dart`）。`txt` は `PlainText.text` + `RubyText.base` + `"\n"` を連結した読み上げテキスト（検索対象）、`rb` は `[{"type":String,"off":int,"base":String,"ruby"?:String,"mark"?:String}]` の注釈配列（`type` 省略時は `"ruby"`、`"kenten"` は傍点で `mark` を持つ）。`newLine` は `txt` 内の `"\n"` として表現する。旧 `runtimeType` 形式も読込可能。

- **避ける**: `plain` 列の物理化や子テーブル `episode_rubies` に正規化しない（本文概念は1列で保つ）。

### Rust コアと描画パイプライン（`crates/`）

組版ルールの正は `lean/`（Lean 4）。Rust 側はその移植と差分テストで拘束する。

- **Lean vectors**: `lean` で `lake exe vectors` を実行した出力。`crates/tategaki-core/tests/fixtures/lean_vectors.json` に固定し、inline/ruby の適合ケースとして使う。
- **Placement**: `tategaki-core` の縦書きレイアウト出力。1 グリフ = `{ch, kind (Base|Ruby), center_x, top_y, size}`。列は右から左へ進む。ページは `Page`（`glyphs: Vec<Placement>`）の列。
- **Scene**: `tategaki-render` が `Placement` を GPU インスタンスに変えたもの。`glyphs: Vec<GlyphInstance>`（テクスチャ付き四角）、`rects: Vec<RectInstance>`（角丸矩形）、`atlas`、`background`。
- **Atlas**: 単チャネル（R8）のグリフ画像アトラス。shelf パッキング、スロット間 1px。
- **wgpu パイプライン**: `glyph`（インスタンス四角 + `textureLoad`）と `rect`（SDF 角丸）の 2 本固定。Vello は使わない。
- **no_std**: `tategaki-core` は `#![no_std]` + `alloc`。`tategaki-render` は `std` feature 無効時 `no_std` + `alloc`（shaping/アトラス/Scene まで）、`std` 有効時のみ wgpu ホスト(`Renderer`)と PNG 出力。
- **lint**: `crates/Cargo.toml` の `[workspace.lints]` を全クレートに適用(`unsafe_code = "forbid"` を含む)。各クレートに `[lints] workspace = true`。
- **避ける**: カスタム描画面に IME・検索欄・設定フォームを自前実装しない（ネイティブの入力部品を重ねる）。視覚回帰の CI golden 画像は作らない。

## 主要な決定（ADR 参照）

- 複数プロバイダ抽象化: [ADR-0001](./docs/adr/0001-multi-provider-abstraction.md)
- Hybrid JSON と FTS 廃止: [ADR-0002](./docs/adr/0002-compact-hybrid.md)
- ルーティングを内製 `tiny_router` に: [ADR-0003](./docs/adr/0003-in-house-router.md)
- 状態管理を内製 `tiny_state` に: [ADR-0004](./docs/adr/0004-in-house-state.md)
- Flutter をやめ Rust コア + wgpu へ: [ADR-0005](./docs/adr/0005-rust-wgpu-core.md)、台帳 [docs/migration/to-wgpu.yaml](./docs/migration/to-wgpu.yaml)
- カクヨムは公式APIなし・公開HTMLの取得解析のみ（robots.txt遵守）
- フェーズ分割（P1〜P4）: エピック #240
