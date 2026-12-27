# Novelty デザインシステム

NSH の Design Guides / Coding Guides に従い、画面より先にトークンと `ui` 層を定義する。

## ビジュアルランゲージ

- **静かな紙面**: 読書が主役。画面は白/暗色のフラットな面とヘアラインで構成し、影は浮くもの（ダイアログ・メニュー・トースト）だけに使う。
- **アクセントは1色**: 青（`primary`）は主要操作と選択状態だけ。状態バッジは中立（`muted`）を基本にし、色だけで意味を伝えない。
- **モバイル優先**: iOS/Android のシステムヘッダー、戻るジェスチャー、44pt 以上のタップ領域。デスクトップ/Web では自前ヘッダーを表示する。

## トークン（`theme.json`）

- 色はセマンティックロールのみ: `background` / `foreground` / `card` / `popover` / `primary` / `secondary` / `muted` / `muted-foreground` / `accent` / `destructive` / `border` / `input` / `ring` / `success` / `warning`。light/dark の両方を定義し、コードに raw hex を書かない。
- 角丸: `radius` 10pt（コントロール・ポップアップ）、`radius-sm` 6pt（バッジ）、`radius-md` 8pt、`radius-lg` 14pt（カード）。
- タイポグラフィ: UI は Noto Sans JP（`font-sans`、`App.tsx` で副作用 import）。本文は源暎こぶり明朝 v6（`import GenEiKoburi from "...ttf"` の値は `GenEi Koburi Mincho v6`。Canvas では ``cx.font = `${size}px ${GenEiKoburi}` ``）。サイズは 12 / 14 / 16 / 18 / 20 / 24pt。
- スペーシング: 4pt 刻み（4 / 8 / 12 / 16 / 20 / 24 / 32）。関係の近さで `gap` を使い分ける。
- 記述: TSX の画面・部品は Tailwind クラスではなく `style` オブジェクトと `src/ui/theme.ts` のトークン関数（`color.*`, `radius.*`, `row`, `flex1`, `screen()`, `divider()` 等）で書く。状態バリアントがクラスでしか表せない `Switch` の track/thumb（`checked:`）だけ最小限のクラスを使う。
- アイコン: Lucide（`assets/icons/*.svg`）を `ui/Icon` で一元化。文字や絵文字をアイコンに使わない。
- モーション: `fast` 150ms / `base` 220ms / `slow` 300ms、押下は `activeStyle={{ opacity: 0.7 }}`（ボタン）と `activeStyle={{ backgroundColor: color.muted() }}`（行）。`motion-reduce` では即時。NSH の `Dialog` / `Menu` / `ToastStack` の標準モーションに従う。

## `ui` 層（`src/ui/`）

`nsh/base` の振る舞い要素をラップし、見た目とサイズだけを提供する。

- `Button` / `IconButton`: `nsh/base` の `Button` をラップ。variant（primary / secondary / outline / ghost / destructive）と size（sm / md、md は minHeight 44）。focus-visible リング、disabled、busy。
- `Field`（`Input`）: `nsh/base` の `Input` をラップ。ラベル・説明・エラー。
- `SwitchRow`: `nsh/base` の `Switch` をラップ（track/thumb をトークンで着色）。
- `SliderRow`: `nsh/base` の `Slider` をラップ。
- `RadioRow`: `nsh/base` の `Radio` / `RadioGroup` をラップ（テーマ選択）。
- `SelectField`: `nsh/base` の `Select` をラップ（`trigger` にスタイル付きの表示面を渡す。ジャンル・並び順・種別・連載状態・文字数）。
- `CheckRow`（検索対象）、`Segmented`（サイト・タブ切替）、`LinkRow` / `SectionHeader`（設定行・見出し）、`Badge` / `ProgressBar` / `EmptyState` / `Loading` / `Icon`。
- `Menu` / `Dialog` / `AlertDialog` / `Toast` / `ContextMenu` は `nsh/base` をそのまま使い、ポップアップ面・項目の共通スタイル `popupStyle()` / `menuItemStyle()` を `ui/popup.ts` に置く。Menu は `open` / `onOpenChange` を signal で持ち、trigger の `onPress` で開く。

## 状態の所有

- `src/store.ts`: アプリ全体のドメイン状態（設定・本棚・履歴・ダウンロード進捗・トースト・ブロッキング）。シグナルは private にし、読み取り関数と変更関数だけを公開する。
- `src/data.ts`: DB・ネットワーク・サイト実装（UI を持たない）。
- 画面固有の一時状態（フィルタ、展開、フォーム入力、ローディング、エラー、ダイアログ）は各ページコンポーネントのローカル signal。
- ナビゲーションは `createNavStack` をモジュールレベルで1つ（Navigation ドキュメントの推奨形）。

## モーション・インベントリ

| 画面 | 変化 | モーション |
|---|---|---|
| 共通 | ボタン押下 | `active:opacity-70`（ボタン）、`active:bg-muted`（行・タブ） |
| 共通 | 画面遷移 | `NavStack` の標準（モバイルはシステム、デスクトップは即時） |
| 共通 | ダイアログ / メニュー / アクションシート | `nsh/base` の標準（Escape / 戻るで閉じる） |
| 共通 | トースト表示 | `ToastStack` の標準スプリング、3.2秒で自動消滅 |
| ホーム | タブ切替 | 即時（`display` 切替、選択状態は `selected:` で表示） |
| 一覧 | 行の押下 | `active:bg-muted` |
| リーダー | ページ送り / スクロール / 話移動 | ユーザー操作に1:1追従（Canvas）。装飾アニメーションなし |
| 設定 | スイッチ / ラジオ / スライダー | `nsh/base` 標準の即時状態変化 |
| ダウンロード | 進捗 | `Progress` の値更新 |
| ローディング | 読込中 | `Loading`（不定形 Progress） |
| reduced motion | すべて | 遷移・スプリングは即時（NSH が処理） |

## アクセシビリティ

- すべての操作は `Button` / `Tab` / `Switch` / `Slider` / `Radio` / `Menu` / `ContextMenu` など意味要素で構成する。
- アイコンのみのボタンは `accessibilityLabel` を必須にし、`IconButton` が受け取る。
- タップ領域は 44pt 以上（`minHeight: 44` / `size: 44`）。
- 状態は色だけでなくラベルで示す（バッジはテキスト、選択は `selected` / `checked` と配色）。
