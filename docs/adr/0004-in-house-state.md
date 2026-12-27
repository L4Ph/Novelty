# ADR-0004: Drop Riverpod and use in-house tiny_state

- Status: accepted
- Date: 2026-11-26
- Related: #323, `packages/tiny_state`, ADR-0003 (`tiny_router`)

## Background

State management used Riverpod 3 (`flutter_riverpod` / `riverpod_annotation` / `riverpod_generator` / `riverpod_lint` / `hooks_riverpod`) and `flutter_hooks`: 50 providers, 40 family references, 188 `overrideWith*` test sites, 19 of 80 `lib/` files importing Riverpod, 133 packages in the lockfile.

Used features were small: 9 loaders were `db.watchX()` streams (drift already shares streams per query), 8 were state holders with their own loading flags, one provider-to-provider dependency, and `select` / `AsyncValue.guard` / observer / pause / resume were unused.

Remix 3's `component` package (`README.md` and `src/runtime/frame.ts`) has no store/signal/atom in its public API: closure state, `handle.update()`, `queueTask` + `AbortSignal`; its Handle is close to Flutter's `State`.

## Decisions

1. **The app root owns long-lived instances.** `MyApp` holds `AppDatabase` / `ApiService` / `PreferencesRepository` / `SettingsController` / `NovelRepository` / `DatabaseMaintenanceController` / `NetworkFallbackBus`, bundles them in `AppServices`, and provides them via a `Scope` (`InheritedWidget`). Replacing the DB recreates the bundle.
2. **`packages/tiny_state` has only four pieces**:
   - `Async<T>`: Loading / Data / Error
   - `Scope`: `InheritedWidget` keyed by type
   - `KeyedLoader<T>`: reloads only when the key changes; cancels stale loads
   - `StreamLoader<T>`: folds a stream into `Async`
3. **State holders are `ChangeNotifier`**, created and disposed by screens or the app root.
4. **Repositories return streams**; family providers become ordinary methods (`watchNovelInfo`, etc.).
5. **No `ref.invalidate` equivalent**: drift streams re-emit on writes.

## Consequences

- Removed: 5 Riverpod packages + `flutter_hooks`, 6 generated files, analysis plugin, `ProviderScope`.
- Hand-written now: DB ownership/replacement order, subscription cleanup, load generations; covered by tests.
- `KeyedLoader` keys must have value equality.
- No automatic disposal magic.

## Alternatives

- **Keep Riverpod, hand-write loaders**: dependencies stay, provider definitions and generated code remain.
- **`signals` / `provider` / `bloc`**: same conceptual weight; does not reduce dependencies.
- **`InheritedNotifier` only**: duplicates async loading/cancellation in 6 places.
