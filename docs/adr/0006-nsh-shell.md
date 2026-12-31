# ADR-0006: Move the shell to Native Shell (NSH) and rewrite fully

- Status: accepted
- Date: 2026-12-28
- Related: ADR-0005, #328, `ext/`, `docs/migration/to-nsh.yaml`

## Background

ADR-0005 decided to drop Flutter and move to a Rust core + wgpu renderer, but left open whether to keep the shell for 5 OSes ourselves or use an existing framework.
The alternatives in ADR-0005 rejected NSH because "it delegates text to the platform, so vertical typesetting ends up custom-drawn on Android/Windows anyway."
However, the reader is already fully custom-drawn, and NSH has `Canvas` and native components, so that objection no longer applies.

NSH is v0.11.1 (2026-12-26), Apache-2.0. It covers iOS/Android/macOS/Windows/Linux/Web from one codebase and delegates native views, Japanese IME and accessibility to the platform. Desktop is not required, so only iOS and Android matter.

## Decisions

1. **The shell is NSH.** Rewrite the whole app in NSH (not a gradual migration; build the new app).
2. **Mixed TSX + Rust.** UI, screens and state live in TSX (`App.tsx` / `src/`); typesetting, the sites and the database live in the nshm crates of `ext/`. The root is a TSX project.
3. **The reader is drawn with NSH `Canvas`.** What `ext/novelty-reader` places is drawn with `fillText`. The wgpu renderer is not used (kept on `origin/feat/native-rust-wgpu-core`). NSH `TextView` is a horizontal document renderer without vertical writing, ruby, kenten or kinsoku, so it is not used.
4. **Lean states the rules the reader is held to.** Which characters may not start or end a line, the space between two of them and where a line may be stretched (`lean/Jlreq/Class.lean`), and how the markup of ruby is read (`Inline.lean`). It proves what follows from them and writes every case out to `lean/vectors.json`, which the tests of `ext/novelty-reader` go through. (An engine of its own, `tategaki-core`, was held to it before, and no page was ever set with it; it is gone.)
5. **Non-reader screens use NSH native views and standard controls.** Japanese IME and accessibility come from the platform. The reader's Canvas lacks text accessibility by default, so it switches to an accessible full-text view when `screenReaderEnabled()` is true.
6. **SQLite stays in Rust.** Schema v20 is preserved for existing users; SQL is written with Reylo typed queries.
7. **Pin the NSH version.** v0.11 is young and may change APIs; follow up after the rewrite.
8. **State changes one way.** TSX asks Rust for something, Rust does all of it, and the answer is what is another now, which TSX puts in the one place it has for it. Rust owns the works, the database and what is kept in memory (`ext/novelty-works`); the text of an episode never reaches TSX (`ext/novelty-reader`). `src/store/works.ts` is the only file that asks, once for each thing to do, and nothing is asked for again to see what became of it; the lint rule `nsh/native-round-trip` holds it to that. What only the app knows (navigation, settings, messages) lives beside it in `src/store/`; transient view state stays in components.
9. **The design system is `ext/novelty-ui`.** Its components are Rust's, styled with typed styles from the tokens of `theme.json` and `src/tokens.rs`, and `tsx/` types them for the screens so that a screen says where one stands and never how it looks. Screens place things with a `View` of `novelty-ui` that has no look to give: a ground, a line, a corner, a margin or the room at an edge is an error of types there (`tsx/host.ts`, held by `src/look.test.tsx`), and NSH's own views are out of their reach by lint. A row is drawn one way on every page, with no line between two (`bar` in `src/row.rs`). TSX edits are hot updates; an edit of a component builds and restarts the app. The code is the source of truth; `oxlint-config-nsh`, `theme.test.ts`, `App.test.tsx` and `lean/App/Shared.lean` hold its rules.
10. **Three crates, all in `ext/`.** `novelty-ui`, `novelty-works` and `novelty-reader`, each imported by TSX under its name. What only Rust uses is a module of the crate that uses it, not a crate.

## Consequences

- Removed: Flutter/Dart app, drift, `tiny_router` / `tiny_state`, etc.
- Kept: Lean spec, DB schema and data, site fetching rules.
- Dart tests are not ported wholesale; only behavior-fixing tests move to Rust.
- Risk: NSH v0.11 is young. Canvas draws glyph-by-glyph; if page turns get slow, swap rendering for a wgpu native component (typesetting stays shared).

## Alternatives

- **Rust-only NSH app (no QuickJS)**: one language, but NSH UI iteration is TSX-first and rebuilds are slower.
- **wgpu native component**: strongest control/performance, but unnecessary while Canvas suffices.
- **NitroUI**: React + native views, iOS/Android only; Rust core becomes second-class and drags in a JS runtime.
- **Exact**: Rust + GPU, but early preview and its own Contract language/scene/store.
- **Lynx**: mature, but its own renderer and CSS/React model returns to what we left Flutter for.
