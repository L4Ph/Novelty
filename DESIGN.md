# Novelty Design System

Novelty follows NSH's Design Guides and Coding Guides. Tokens and the `ui` layer
come before screens: features compose `ui`, never `nsh/base` directly.

## Visual language

- **Quiet paper**: reading is the product. UI chrome uses warm paper surfaces and
  hairlines; shadows explain stacking (menus, dialogs, toasts) only.
- **One accent**: indigo (`primary`) marks the main action and selection. Status
  badges stay neutral unless the state has meaning; color is never the only signal.
- **Reader is separate**: the reader has its own paper/ink/ruby tokens, independent
  of UI chrome.
- **Mobile first**: system headers, back gestures and 44pt (iOS) / 48dp (Android)
  touch targets. Desktop/web keep a custom header and `Tabs` fallback.

## Color tokens (`theme.json`)

All colors are semantic roles with light and dark values. Raw hex/rgba belongs in
`theme.json` (and shadow definitions in `src/ui/theme.ts`) only.

- **Surface/foreground**: `background`, `foreground`, `card`, `card-foreground`,
  `popover`, `popover-foreground`, `muted`, `muted-foreground`
- **Action/state**: `primary`, `primary-foreground`, `primary-hover`,
  `primary-active`, `primary-subtle`, `secondary`, `secondary-foreground`,
  `secondary-hover`, `secondary-active`, `destructive`, `destructive-foreground`,
  `destructive-hover`, `destructive-active`, `destructive-subtle`, `accent`,
  `accent-foreground`
- **Status**: `success`, `success-foreground`, `success-subtle`, `warning`,
  `warning-foreground`, `warning-subtle`
- **Structure**: `border`, `input` (3:1+ control boundary), `ring`, `overlay`,
  `row-hover`, `row-pressed`, `selected`, `selected-foreground`
- **Icons**: `icon`, `icon-muted`, `icon-primary`, `icon-on-primary`,
  `icon-destructive`, `icon-success`, `icon-warning`
- **Reader**: `reader-background`, `reader-foreground`, `reader-ruby`,
  `reader-selection`

### Palette

| token | light | dark |
|---|---|---|
| background | `#FAF9F5` | `#151513` |
| foreground | `#1C1B18` | `#ECE9E1` |
| card | `#FFFFFF` | `#1E1D1A` |
| muted | `#EFECE5` | `#24221E` |
| muted-foreground | `#5F5B53` | `#A8A297` |
| border | `#DEDAD0` | `#34312B` |
| input | `#8A8578` | `#7A756A` |
| primary | `#3B5BDB` | `#8FA8FF` |
| primary-foreground | `#FFFFFF` | `#11131A` |
| primary-subtle | `#E8ECFB` | `#1E2740` |
| destructive | `#C53030` | `#FF8A80` |
| success | `#1E7A45` | `#6BD99B` |
| warning | `#946200` | `#E8B85C` |
| reader-background | `#FBF8F0` | `#121210` |
| reader-foreground | `#201F1B` | `#E9E5DB` |
| reader-ruby | `#7A3E3E` | `#E3A0A0` |

Verified contrast (light/dark): body 16.35 / 15.07, muted-fg 6.41 / 7.21,
primary 5.38 / 8.02, primary-foreground 5.67 / 8.14, input 3.49 / 3.99,
reader 15.54 / 14.91, ruby 7.65 / 8.75.

## Non-color tokens (`src/ui/theme.ts`)

- **Radius**: `radius-sm` 4 (badges, small controls), `radius` 8 (controls,
  popups, inputs), `radius-lg` 12 (surfaces holding controls), `radius-full` 999.
- **Spacing**: 2 / 4 / 8 / 12 / 16 / 24 / 32 (4pt grid). Screen gutter 16,
  section gap 24, row padding 16.
- **Typography**: 12/16, 13/18, 15/22, 17/24, 20/28, 24/32, 28/36; weights
  400/500/600/700; CJK letter-spacing 0. UI font is Noto Sans JP; Canvas reader
  font is GenEi Koburi Mincho v6.
- **Control size**: `sm` 36 (visual; `hitSlop` restores 44/48), `md` 44 (iOS) /
  48 (Android), `lg` 56. Size sets height, padding, text, icon and gap together.
  Rows: min 56, two-line 64. Icons: 14 / 16 / 20 / 24.
- **Elevation**: flat base (cards/rows use border, no shadow). Popups share one
  surface (popover background, border, radius, one shadow); dialogs use the
  stronger shadow. Shadows live in `src/ui/theme.ts` (`shadow.popover`,
  `shadow.dialog`).
- **Motion**: instant 120ms, fast 180ms, base 240ms, slow 360ms, slower 500ms.
  Easings: enter `ease-out`, between `ease-in-out`, leave `ease-in`, press
  `cubic-bezier(0.22, 1, 0.36, 1)`. Press scale 0.97 (icon button 0.95).
  `reduceMotion()` turns transitions off and skips reveal/entrance motion.
- **Focus ring**: 2px outside the border (`outlineOffset: 2`), color `ring`,
  radius follows the control.

## `ui` layer (`src/ui/`)

`ui` wraps the behavior of `nsh/base` and owns look, size and accessibility
forwarding. Pages never import `nsh/base`. Tailwind classes are limited to state
variants that `nsh/base` exposes only as classes (Switch track/thumb, Select
item selected/check, Accordion chevron); everything else is `style` + tokens.

- `Button` / `IconButton` / `RowButton`: variants primary / secondary / outline /
  ghost / destructive; sizes sm / md / lg; hover/active/disabled/focus states;
  icon tone per variant; icon-only buttons require `label`.
- `Field`: label, description, error wired through `accessibilityDescribedBy`
  and `accessibilityState.invalid`; error is `role="alert"`.
- `SwitchRow` / `CheckRow` / `RadioRow` / `SliderRow`: labeled controls with
  descriptions, focus ring, touch targets, and `onChangeEnd` for sliders.
- `SelectField` / `Segmented` / `Tabs`: wrapped controls with the app's sizes,
  states and focus rings.
- `Menu` (`MenuPopup`, `AppMenuItem`, `AppMenuSeparator`): shared popup surface
  and overlay scrim; triggers expose `expanded` / `hasPopup`.
- `Dialog`: `confirmAction`, `showAlert`, `showError` (summary + detail + copy),
  `BlockingDialog` (modal `Dialog`, focus trapped, back disabled).
- `ToastViewport`: `ToastStack` with `Toast` role status/alert and pause on expand.
- `Surface`, `Separator`, `SectionHeader`, `ListItem`, `Badge`, `ProgressBar`,
  `Loading`, `EmptyState`, `Icon` (role-based tone).
- `GalleryPage` (development builds only, under More): every component in its
  variants, sizes and states, with a light/dark preview switch.

## Code quality gates

- Rust: every crate under `crates/` and `ext/novelty-native` denies warnings,
  `unsafe_code` (forbid except the Android platform glue), and the Clippy
  `all`, `pedantic`, `nursery` and `cargo` groups.
- TSX/JS: `oxlint` with `packages/nsh-oxlint-config` (NSH-doc-derived rules:
  semantic color tokens, no palette/arbitrary classes, `src/ui` boundary,
  icons as SVG, no signal writes in effects, accessible pressables, stable
  keys, no broad suppressions). `oxfmt` formats TS/TSX/JS/JSON.
- `mise run check` runs both; `nsh check`, `mise run lint` and
  `mise run fmt-ts` are available separately.

## State ownership

Follows NSH Coding Guides: domain state lives in `src/store/` as module-level
stores with private signals and accessors/mutators; transient view state stays
in the component; state shared by a subtree would use `context`; persisted data
lives in SQLite.

- `src/store/`: `settings`, `library`, `history`, `downloads`, `toasts`,
  `blocking`, `revisions`, `nav`, `bootstrap`.
- `src/data/`: pure repositories (`db`, `novels`, `library`, `history`,
  `settings`, `reader`, `search`, `catalog`, `content`, `errors`, `types`).
- `AppError` (`{ title, message, detail }`) normalizes failures; raw exception
  strings are never shown directly.
- Navigation is one module-level `createNavStack` (Navigation docs).

## Motion inventory

| Screen | Change | Motion |
|---|---|---|
| Global | Button press | scale 0.97 (icon 0.95), fast settle, background transition 120ms |
| Global | Hover wash | background transition 120ms ease-out |
| Global | Navigation stack | `NavPage animation="slide"` (system slide on mobile and desktop; `none` with reduced motion) |
| Global | Menu / select / dialog | `nsh/base` standard popup/dialog motion; reduced motion instant |
| Global | Toast | `ToastStack` spring; enter/exit opacity + 8pt translate, fast; reduced motion 0ms |
| Home | Tab change | system `TabBar` (mobile) / `Tabs` indicator (desktop); content fades and slides 8pt, base 240ms, reduced motion instant |
| Lists | Row press | background wash 120ms; no movement |
| Detail | Story expand | `Accordion` / text toggle instant; no reveal animation |
| Detail | Download progress | `Progress` value updates; no decorative motion |
| Reader | Page turn / scroll | 1:1 follow user gesture on Canvas; no decorative animation |
| Reader | Episode change | Content fades in and slides 24pt from the reading direction, base 240ms; reduced motion instant |
| Reader | AppBar / page indicator | instant show/hide |
| Settings | Switch / radio / slider | `nsh/base` native state change; slider thumb follows pointer |
| Loading | Indeterminate bar | pulse 1.2s; static bar when reduced motion |
| Gallery | Blocking demo | `BlockingDialog` fade; reduced motion instant |

## Accessibility acceptance criteria

- All text is native `Text`; icons are hidden from assistive tech.
- Icon-only controls have an accessible label; labels never include roles.
- State uses `accessibilityState` (`disabled`, `selected`, `checked`, `busy`,
  `expanded`, `invalid`, `hasPopup`) and correct roles.
- Fields connect label, description and error via `accessibilityLabel` /
  `accessibilityDescribedBy` / `accessibilityState.invalid`.
- Toasts use role `status` (info) or `alert` (error) and announce on show;
  reader page/episode changes and download/export/import completion call
  `announce()`.
- Touch targets: iOS 44pt, Android 48dp; small visuals use `hitSlop`.
- Focus ring on every control; keyboard activation works through `nsh/base`.
- `reduceMotion()` respected; `fontScale()` layouts do not use fixed heights
  that clip text; `setLocale("ja")` is set for screen-reader state words.
- Reader: `screenReaderEnabled()` switches to a full-text accessible view
  (ruby as `親文字（読み）`, prev/next/settings/close controls); Canvas mode
  exposes current page/episode label and accessibility actions.
- Blocking operations use `BlockingDialog` (modal, focus trap, back blocked).
- Verify light/dark, maximum text size, reduced motion and TalkBack/VoiceOver
  on device; test IDs on key controls.
