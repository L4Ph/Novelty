# ADR-0005: Drop Flutter and move to a Rust core + wgpu renderer

- Status: accepted (shell, language stack and renderer superseded by ADR-0006)
- Date: 2026-12-17
- Related: #328, `crates/`, `lean/`, `packages/tategaki`, `docs/migration/to-nsh.yaml`

## Background

Typesetting was already in-house: `packages/tategaki` (~9,800 lines) implemented character classes, kinsoku, spacing, ruby, kenten and pagination. Flutter only provided glyph rasterization (`TextPainter` + `FontFeature('vert')`), 2D drawing (`CustomPaint` / `Picture`) and the 5-OS shell (build/sign/store/IME/a11y/lifecycle).

Flutter still interposed Skia/Impeller, Dart VM and widget constraints for a renderer that only needed to place glyphs from our layout. Vertical glyphs and text selection/accessibility already lacked platform support, so Flutter paid custom-drawing costs too.

The oracle for typesetting rules is `lean/`: `lake exe vectors` emits inline/ruby conformance cases as JSON, so implementations are language-independent.

## Decisions

1. **Rust workspace in `crates/`**:
   - `tategaki-core`: pure rules (Lean `Jlreq.Inline` / `App.Ruby` / `Jlreq.Class` port + vertical layout → `Placement` list)
   - `tategaki-render`: `rustybuzz` (TTB + `vert`) + `swash` rasterizer + glyph atlas + wgpu renderer
2. **No Vello**: only textured quads and rounded rects; two wgpu pipelines (glyph instanced quad with atlas `textureLoad`; rect SDF rounded rect).
3. **Mobile first**: iOS (UIKit host) and Android (android-activity + wgpu); desktop later.
4. **Lean is the oracle**: fix `lake exe vectors` output in `crates/tategaki-core/tests/fixtures/lean_vectors.json` and diff-test inline/ruby extraction; property tests match `lean/Jlreq/Class.lean`.
5. **Fonts load at runtime from the OS**, not bundled; tests use `fc-match` and skip when missing.
6. **Use native input components**: no custom-drawn search fields/settings; custom drawing starts with the reader.
7. **No visual-regression golden images**: Lean vector diffs and deterministic draw command lists are fixed; GPU output checked manually with offscreen PNG.
8. **All crates `no_std`**: `tategaki-core` `#![no_std]` + `alloc`; `tategaki-render` also `no_std` through wgpu/PNG encoding; `std` only in `render_page` binary and tests. `unsafe_code = "forbid"`.
9. **Workspace lints**: `warnings = "deny"`, `unsafe_code = "forbid"`, clippy all/pedantic deny, nursery/cargo warn; allow `multiple_crate_versions`.
10. **Keep the Flutter app until hosts exist**; final slice removes `lib/` / `packages/tategaki` (ledger `docs/migration/to-nsh.yaml`).

## Consequences

- `cargo test` and `cargo run -p tategaki-render --bin render_page` produce a vertical page PNG with ruby on real hardware (Linux/RADV); GPU tests skip without an adapter.
- `＃base《mark》` is a Rust-side kenten syntax extension not yet reflected in Lean `Jlreq/Inline.lean`.
- Remaining (ledger): tate-chu-yoko/rotation (UTR #50), line adjustment (JLREQ §3.8), appendices B–E, Lean Hybrid model, iOS/Android hosts, DB layer, settings/library/search UI, desktop, Flutter removal.
- Custom-drawn body selection/a11y is lost, but the existing `tategaki` (CustomPaint) already had the same limitation.

## Alternatives

- **Keep Flutter + Rust engine**: cheapest shell, but keeps Skia/Impeller and Flutter breaking changes.
- **NSH**: platform text lacks vertical typesetting on Android/Windows, so custom drawing returns anyway; mobile track record was thin (later revisited in ADR-0006).
- **Makepad**: Rust custom drawing with mobile support, but vertical Japanese is custom anyway; no advantage over two thin hosts.
- **Per-OS native drawing (CoreText/Pango/Canvas)**: high quality, but kinsoku/ruby would be implemented 2–4 times; Lean oracle does not halve maintenance.
