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
npm install
mise run run      # run the app (nsh run)
mise run check    # rustfmt/clippy + oxfmt/oxlint (run `nsh check` separately)
mise run lint     # oxlint + nsh-oxlint-config tests
mise run fmt-ts   # oxfmt for TS/TSX/JS/JSON
mise run test     # cargo test for every crate
mise run lean     # build the Lean specification
```

## Android signing

NSH does not read Gradle's `key.properties`; `scripts/package-android.sh` maps it to `nsh package` flags.

1. Copy `android/key.properties.example` to `android/key.properties` (or the old `android/app/key.properties`).
2. Put your upload keystore next to it (default `android/upload-keystore.jks`) and fill in `storeFile`, `keyAlias`, `storePassword` (keep `keyPassword` equal to `storePassword`; NSH takes one keystore password).
3. Run `mise run package-android -- --format aab` (or `--format apk`).

Never commit `key.properties` or the keystore.

## Releasing

1. Set `version` and `build` in `nsh.json`. `build` is the Android version code and has to grow with every release. v1.18.1 went up to 4161, because Flutter numbered each ABI separately, so NSH releases start at 5000.
2. When the crates have changed, run `mise run licenses` after packaging once, commit what it writes, and package again. It fails on a crate that comes without its license text.
3. Run the Release workflow on `main`. It signs with the secrets `KEYSTORE_BASE64`, `KEY_STORE_PASSWORD` and `KEY_ALIAS`, and leaves a draft release with an APK per ABI and an AAB for Google Play.
4. Install the draft's APK for your device over the previous release, then publish the draft. Publishing creates the tag.

## Layout

- `App.tsx`, `src/`: NSH app UI (TSX)
- `ext/novelty-ui`: the design system: components in Rust, and their types for the screens (`tsx/`)
- `ext/novelty-native`: Rust nshm wrapper exposing the crates below to TSX
- `crates/tategaki-core`: Lean-derived vertical typesetting rules (no_std)
- `crates/novelty-content`: Hybrid JSON and inline content model
- `crates/novelty-parsers`: narou/kakuyomu body HTML parsers
- `crates/novelty-sites`: narou/kakuyomu API and page parsers
- `crates/novelty-shelf`: the works, episodes and lists at hand, from memory, the database or the sites
- `crates/novelty-tategaki`: vertical/horizontal reader layout engine
- `crates/novelty-db`: SQLite schema, migrations, queries and backups
- `crates/novelty-platform`: platform file pick/save glue
- `crates/novelty-licenses`: writes `assets/licenses.json`, the licenses the app shows (a tool, not part of the app)
- `lean/`: specification of the typesetting rules (Lean 4)
- `packages/nsh-oxlint-config`: Oxlint preset derived from the NSH documentation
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
