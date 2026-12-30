# Project Overview

Novelty is a novel viewer for the websites "小説家になろう" (Let's Become a Novelist) and "カクヨム" (Kakuyomu), built with [Native Shell](https://nsh.dev/) (NSH) as a TSX + Rust (mixed) app targeting iOS and Android. It is an unofficial client focused on an optimal vertical-text reading experience.

The project stack:
- **Framework:** Native Shell (NSH) mixed app (`nsh.json`, `App.tsx`, `src/` TSX)
- **Design system:** `ext/novelty-ui`, components in Rust that the TSX screens use through its types
- **Rust side:** `ext/novelty-works` (the works: sites, database, what is at hand) and `ext/novelty-reader` (an episode set and drawn). TSX asks in `src/store/works.ts` alone, once for each thing to do, and gets what is another for it; `nsh/native-round-trip` holds it to that
- **Reader rendering:** NSH `Canvas` drawn from what `ext/novelty-reader/src/tategaki` places, with an accessible text view when a screen reader is enabled
- **Spec oracle:** Lean 4 under `lean/`
- **Database:** SQLite (schema v20)
- **Checks:** the hooks of `hk.pkl`: a commit is formatted and linted, a push is built and tested for what it changes; there is no CI. `release.yml` drafts a release by hand
- **Tasks:** mise

See `docs/adr/0005-rust-wgpu-core.md` and `docs/adr/0006-nsh-shell.md` for the migration decisions, and `docs/migration/to-nsh.yaml` for the ledger. The design system is code: colors and fonts in `theme.json`, sizes in `ext/novelty-ui/src/tokens.rs`, components in `ext/novelty-ui/src/`, what a screen may set on them in `ext/novelty-ui/tsx/` (its `View` takes no look: when types refuse a style, the part belongs in `ext/novelty-ui`), and the rules in `packages/nsh-oxlint-config`, `theme.test.ts`, `App.test.tsx` and `lean/App/Shared.lean`.

## Building and Running

### Prerequisites
- mise (task runner and environment manager; installs `nsh` and Rust)
- Android SDK / JDK and Xcode for device targets

### Setup
```bash
git clone https://github.com/L4Ph/Novelty.git
cd Novelty
mise install
npm install
mise exec -- hk install --mise   # the hooks
```

### Running
```bash
mise run run    # nsh run
mise run check  # cargo fmt + clippy
mise run test   # cargo test --workspace
mise run app    # nsh check + nsh test (screens, transitions, contrast)
mise run lean   # lake build, and that the tests replay the spec
mise run mutants # what no test notices in the Rust lines that are not on main yet
mise run anneal  # that the compiled rules of a line are those of the spec
```

## Agent skills

### Issue tracker

Issues and PRDs live as GitHub issues in this repo, operated via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Words the app shows

Japanese on the screens is written as Japanese apps write it: what a word of English is commonly called (バージョン, never 版), no words of developers (取得, パス, 組版), one word for one thing. An error says what failed in its title and what can be done in its message (`src/data/errors.ts`). Go over new text with the `yomiyasu` skill (`gh skill install nanaism/yomiyasu yomiyasu --scope user`). `RETIRED` in `App.test.tsx` stops the words that were given up.
