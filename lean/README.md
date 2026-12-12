# jlreq — 組版仕様の形式化 (Lean 4)

縦書き表示の不具合（ルビ記法が素通りする、ルビの親文字が消える等）は、
「描画」ではなく「組版ルールの仕様がコードのどこにも無い」ことに起因する。
このディレクトリは、その**純粋な組版ルールだけ**を Lean 4 で定義し、
証明を通したものを正とするためのもの。

描画・計測・Widget 制約は対象外（Lean では表現できない）。

## 現在の範囲

| モジュール | 内容 | 主な定理 |
|---|---|---|
| `Jlreq/Inline.lean` | インライン内容モデルと `｜親文字《ルビ》` 記法 | `parse_render`（文字の欠落・重複・順序入れ替えなし）、`tryRuby_spec`、`takeUntil_spec` |
| `Jlreq/Class.lean` | JLREQ 30 文字クラス、行頭/行末禁則、分割禁止、既定アキ量 | `classes_complete`、`no_break_after_opening`、`no_break_before_closing`、`aki_le_half` |
| `App/Ruby.lean` | HTML `<ruby>` の抽出契約（`Seg` → `Inline`） | `extractRuby_plain`（親文字は絶対に消えない）、`extractRuby_reading`（ルビは絶対に消えない） |

`parse_render` と `extractRuby_plain` が本命。現行 Dart 実装は
`<rt>` が壊れていると親文字ごと捨て、`<rb>` が無いと親文字も捨てるため、
これらの定理を満たしていない。

## 仕様としての意図的な決定

- ルビ記法は `｜親文字《ルビ》` のみ。`｜` の無い `《...》` は書名と
  区別できないのでリテラル。
- 空の親文字・空のルビ・未終端の `《` はリテラル（入力を捨てない）。
- HTML の `<ruby>` はここでは扱わない。パーサー側の責務。

## 実行

Lean 4 は `elan` で導入する（`mise` 管理外）。

```bash
curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf | sh -s -- -y
export PATH="$HOME/.elan/bin:$PATH"
cd lean
lake build          # 証明を含めてビルド
lake exe vectors    # Dart 側の適合テスト用 JSON を出力
```

`lake exe vectors` は `{"inline": [...], "ruby": [...]}` を出力する。
`test/fixtures/` に置き、Dart の実装がこの仕様どおりに動くかを差分テストする
（次のスライスで配線する）。

既知の未決: 親文字が空の `<ruby><rt>x</rt></ruby>` は、現在の仕様では
`ruby "" x` として両方を保存する。描画側で読みとして出すか、通常テキストに
落とすかは未決定（どちらでも文字は失われない）。

## JLREQ のどこまでを Lean に持てるか

JLREQ の規範は「規則」と「表」に分かれる。

| 部分 | 状態 |
|---|---|
| 30 文字クラス（付録 A） | Lean 化済み |
| 行頭禁則・行末禁則（§3.1.7 / §3.1.8） | Lean 化済み |
| 分割禁止（§3.1.10） | 規則版を Lean 化済み（付録 C の全マトリクスは未） |
| 既定アキ量（§3.1.2〜§3.1.10） | 規則版を Lean 化済み（付録 B の全マトリクスは未） |
| 付録 B/C/D/E のマトリクス | **未**。HTML に存在せず PDF のみ |
| 行の調整（§3.8） | 未 |
| ルビ・傍点・割注・数式（§3.3 / §3.7.4） | 未 |

「JLREQ 準拠」を名乗るには、付録 B〜E の PDF 表を転記して
`docs/research/jlreq-classes-and-spacing.md` の再構成値と突き合わせる必要がある。
そのため次の作業は **PDF → CSV → Lean と Dart の両方を生成**する一本化を先に行う。
手で 30×30 を2箇所に書くと、また信用できない仕様書が増えるだけ。

## 次のスライス

0. HTML トークナイザ層（`<rp>` 除去、閉じ忘れ、二重タグ、`&amp;`）の契約化
1. `Jlreq/CharClass.lean` — JLREQ 文字クラス（`TategakiCharClass` の上位集合）
2. `Jlreq/Aki.lean` — 文字間の空き量（`Rat`）。`0 ≤ aki ≤ 1em` と括弧のベタ組を証明
3. `Jlreq/Break.lean` — 禁則・行分割。内容保存と行幅上限を証明
4. `Jlreq/Column.lean` — 列詰めと行末調整
5. `Jlreq/Page.lean` — ページ分割

注意: JLREQ 付録 B〜E の表は HTML に存在せず PDF のみ。
`docs/research/jlreq-classes-and-spacing.md` の表は再構成値なので、
仕様は「このリポジトリが採用する規則」として明示し、JLREQ 準拠を
名乗るのは表の突き合わせが済んでからにする。

## 仕様の置き場所（アプリ全体に広げる場合の方針）

Lean は「純粋な計算の仕様」の置き場所であり、全部を Lean に移すと
動かない仕様書が増えるだけになる。次の3層に分ける。

| 層 | 置き場所 | 対象 | 強制方法 |
|---|---|---|---|
| 1. 証明付き仕様 | Lean (`Jlreq/`, 将来 `App/`) | 純粋関数・データ変換 | `lake build` + Dart 差分テスト |
| 2. モデル仕様 | Lean（証明は安全不変条件のみ） | 状態機械（Async、ルーター、DL管理） | 同上 |
| 3. 文章 | ADR / CONTEXT / research | なぜ・語彙・一次情報の引用 | レビュー |

- `DESIGN.md` の**挙動の記述**は、対応する Lean モジュールができた時点で削除する。
- ADR（なぜその設計か）と CONTEXT（語彙）は Lean では表現できないので残す。
- `docs/research/` は仕様ではなく一次情報の引用。残すが、正しさの根拠にはしない。

### 移行候補（不具合・データ損失に直結する順）

1. `Inline` — 完了
2. `Hybrid` — `decode (encode xs) = xs`、`rb` の offset が `txt` 内に収まる
3. `CharClass` / `Aki` — 空き量の範囲と括弧のベタ組
4. `Break` / `Column` / `Page` — 内容保存・行幅上限・停止性
5. `Async` — Loading から必ず Data/Error に抜ける
6. `RouteStack` — push/pop 後もスタックが空にならない
7. `Ncode` / episode index — 正規化の冪等性
