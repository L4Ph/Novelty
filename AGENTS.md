# Project Overview

This is a Flutter project called "Novelty," a cross-platform novel viewer for the website "小説家になろう" (Let's Become a Novelist). The application is designed to provide an optimal reading experience, built from the ground up with a focus on simplicity and modern features. It is a client application for the "小説家になろう" website and is developed using the Flutter framework, ensuring a consistent and comfortable user experience across iOS, Android, and desktop platforms (Windows, macOS, Linux).

The project uses a modern and robust technology stack, including:
- **Framework:** Flutter (migrating away — ADR-0005)
- **Typesetting + rendering (migration target):** Rust workspace under `crates/` (`tategaki-core`, `tategaki-render` with wgpu), spec oracle in Lean under `lean/` (`lake build`)
- **State:** plain `ChangeNotifier` controllers + a `Scope` from `packages/tiny_state` (ADR-0004)
- **Routing:** `tiny_router` (in-house, ADR-0003)
- **Database:** Drift (SQLite)
- **API Client:** tiny_http
- **CI/CD:** GitHub Actions

## Building and Running

To set up the development environment and run the project, follow these steps:

### Prerequisites
- Flutter (stable channel)
- mise (task runner and environment manager)

### Setup
1. **Clone the repository:**
   ```bash
   git clone https://github.com/L4Ph/Novelty.git
   cd Novelty
   ```
2. **Install dependencies:**
   ```bash
   mise run get
   ```
3. **Run code generation:**
   ```bash
   mise run codegen
   ```

### Running the Application
```bash
mise run run
```

### Rust core and wgpu renderer (migration)
```bash
mise run rust-test     # cargo test (GPU render test skips without an adapter/font)
mise run rust-clippy   # cargo clippy --all-targets -- -D warnings
cd crates && cargo run -p tategaki-render --bin render_page -- page.png

# Android host (x86_64 emulator; needs the AVD started with `mise run emulator`)
mise run android-run

# Benchmarks
mise run bench              # layout/scene/offscreen GPU on the host (release)
mise run android-bench      # APK with TATEGAKI_BENCH frame logging
mise run android-frame-stats  # median/p90/max frame ms from logcat
```

## Agent skills

### Issue tracker

Issues and PRDs live as GitHub issues in this repo, operated via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.