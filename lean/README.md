# jlreq — formalizing typesetting rules (Lean 4)

Vertical-writing bugs (ruby syntax passing through, ruby base characters disappearing, etc.) come from the absence of a specification for typesetting rules in code, not from rendering. This directory defines only the **pure typesetting rules** in Lean 4 and treats the proven definitions as the source of truth.

Rendering, measurement and widget constraints are out of scope (not expressible in Lean).

## Current scope

| Module | Content | Main theorems |
|---|---|---|
| `Jlreq/Inline.lean` | Inline content model and `｜base《ruby》` syntax | `parse_render` (no lost/duplicated/reordered characters), `tryRuby_spec`, `takeUntil_spec` |
| `Jlreq/Class.lean` | JLREQ 30 character classes, line-start/line-end kinsoku, unbreakable pairs, default spacing | `classes_complete`, `no_break_after_opening`, `no_break_before_closing`, `aki_le_half` |
| `App/Ruby.lean` | HTML `<ruby>` extraction contract (`Seg` → `Inline`) | `extractRuby_plain` (base text never disappears), `extractRuby_reading` (reading never disappears) |
| `App/Shared.lean` | Navigation, and the title or episode row that stays on screen across it (`src/store/nav.ts`) | `opened_thing_moves` (what was pressed moves), `nothing_else_moves`, `names_unique`, `settle_lands` |

`parse_render` and `extractRuby_plain` are the core. The old Dart implementation dropped base text when `<rt>` was broken and when `<rb>` was missing, violating these theorems.

## Deliberate specification decisions

- Ruby syntax is only `｜base《ruby》`. `《...》` without `｜` is literal because it cannot be distinguished from a book title.
- Empty base, empty ruby and unterminated `《` stay literal (never drop input).
- HTML `<ruby>` is handled by parsers, not here.

## Running

Install Lean 4 with `elan` (outside `mise`):

```bash
curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf | sh -s -- -y
export PATH="$HOME/.elan/bin:$PATH"
cd lean
lake build          # build including proofs
lake exe vectors    # emit JSON conformance vectors
```

`lake exe vectors` emits `{"inline": [...], "ruby": [...], "shared": [...]}`, kept in `crates/tategaki-core/tests/fixtures/lean_vectors.json`. `cargo test` checks the first two against the Rust code; `App.test.tsx` takes the walks of `shared` in the app. Emit it again after changing the spec.

Known open issue: `<ruby><rt>x</rt></ruby>` with empty base currently keeps both as `ruby "" x`; whether the renderer shows it as reading or plain text is undecided (no characters are lost either way).

## How much of JLREQ Lean can hold

| Part | Status |
|---|---|
| 30 character classes (Appendix A) | in Lean |
| Line-start/line-end kinsoku (§3.1.7 / §3.1.8) | in Lean |
| Unbreakable pairs (§3.1.10) | rules in Lean (full Appendix C matrix not yet) |
| Default spacing (§3.1.2–§3.1.10) | rules in Lean (full Appendix B matrix not yet) |
| Appendix B/C/D/E matrices | **not yet**; only in PDF, not HTML |
| Line adjustment (§3.8) | not yet |
| Ruby, kenten, warichu, math (§3.3 / §3.7.4) | not yet |

To claim "JLREQ compliant", transcribe the Appendix B–E PDF tables and compare with the reconstructed values in `docs/research/jlreq-classes-and-spacing.md`. The next step is a single PDF → CSV → Lean/Dart generation pipeline rather than hand-writing 30×30 twice.

## Next slices

0. HTML tokenizer layer contract (`<rp>` removal, unclosed tags, nested tags, `&amp;`)
1. `Jlreq/CharClass.lean` — JLREQ character classes
2. `Jlreq/Aki.lean` — spacing (`Rat`); prove `0 ≤ aki ≤ 1em` and bracket solid setting
3. `Jlreq/Break.lean` — kinsoku and line breaking; prove content preservation and width bound
4. `Jlreq/Column.lean` — column filling and line-end adjustment
5. `Jlreq/Page.lean` — pagination

Note: JLREQ appendices B–E exist only as PDF; the tables in `docs/research/jlreq-classes-and-spacing.md` are reconstructed. Treat the spec as "the rules this repository adopts" and claim JLREQ compliance only after table comparison.

## Where specs live (if expanded across the app)

Lean is for pure computation specs; moving everything to Lean only creates non-running specs. Split into three layers:

| Layer | Location | Scope | Enforcement |
|---|---|---|---|
| 1. Proven spec | Lean (`Jlreq/`, future `App/`) | Pure functions / data conversion | `lake build` + diff tests |
| 2. Model spec | Lean (safety invariants only) | State machines (Async, router, DL) | Same |
| 3. Prose | ADR / CONTEXT / research | Why, vocabulary, primary sources | Review |

- Delete behavior descriptions from `DESIGN.md` once a Lean module covers them.
- ADR (why) and CONTEXT (vocabulary) cannot be expressed in Lean and stay.
- `docs/research/` cites primary sources; it is not the correctness oracle.

### Migration candidates (ordered by bugs/data loss risk)

1. `Inline` — done
2. `Hybrid` — `decode (encode xs) = xs`; `rb` offsets fit in `txt`
3. `CharClass` / `Aki` — spacing range and bracket solid setting
4. `Break` / `Column` / `Page` — content preservation, width bound, termination
5. `Async` — Loading always reaches Data/Error
6. `RouteStack` — done (`App/Shared.lean`)
7. `Ncode` / episode index — normalization idempotence
