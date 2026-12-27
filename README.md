# Novelty

A vertical-text novel viewer designed from scratch for "小説家になろう" (Let's Become a Novelist) and "カクヨム" (Kakuyomu).

Offline-first, with vertical writing, advanced search, rankings and backups.

The app is being rewritten as a Native Shell (NSH) TSX + Rust mixed app targeting iOS and Android.

## Features

- **Vertical / horizontal reading**: vertical typesetting tuned for Japanese novels. Adjust font, line height and text size.
- **Offline reading**: downloaded works stay readable without a network connection.
- **Discovery**: switch between narou and kakuyomu rankings, and search with detailed filters.
- **Data management**: export and restore library and reading history backups.

## Supported sites

小説家になろう / カクヨム (abstracted through `NovelSource` so new sites can be added).

## Development

```bash
mise install
mise run run      # run the app (nsh run)
mise run check    # cargo fmt + clippy
mise run test     # cargo test --workspace
mise run lean     # build the Lean specification
```

## Layout

- `App.tsx`, `src/`: NSH app UI (TSX)
- `ext/novelty-native`: Rust nshm (typesetting, parsers, SQLite exposed to TSX)
- `crates/tategaki-core`: vertical typesetting rules (no_std)
- `lean/`: specification of the typesetting rules (Lean 4)
- `docs/`: ADRs, migration ledger, research notes

## License

- [PolyForm Strict 1.0.0](./LICENSE)
- Bundled fonts (`assets/fonts/`): [SIL Open Font License 1.1](./assets/fonts/OFL.txt)

## Issues

Report bugs and requests on [Issues](https://github.com/L4Ph/Novelty/issues) (pull requests are not accepted).

---

"小説家になろう" is a registered trademark of Hina Project Inc.

"カクヨム" is a service of KADOKAWA Corporation.

This app is an unofficial client and is not affiliated with either company.
