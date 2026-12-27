# ADR-0003: Drop go_router and use in-house tiny_router

- Status: accepted
- Date: 2026-11-24
- Related: #320 (remove `dynamic_color`), `packages/tiny_router`

## Background

`lib/router/router.dart` declared 12 routes and 4 branches with go_router 17 + go_router_builder (300 lines + 270 generated). Only `initialLocation` / `errorBuilder` / `StatefulShellRoute` / `parentNavigatorKey` / typed routes were used; `redirect`, `refreshListenable`, `extra`, URL restoration, browser back, deep links and web were unused. Typed routes were still strings validated at runtime.

The project prefers in-house dependencies (`tiny_http`, `tategaki`, parsers, removing `dynamic_color`), and DartNative migration was under consideration.

## Decisions

1. **Routing state is a stack of typed Destinations.** No URL strings. `sealed class NovelDestination` describes 13 screens with typed arguments and value equality.
2. **`packages/tiny_router` (pure Dart, zero deps) holds one stack**: `RouteStack<D>` with `entries` / `top` / `canPop` / `push` / `pop` / `popToRoot` / `replaceTop` / `clear` / `addListener`. The initial entry is the floor; pushing the same top destination is ignored.
3. **The package adapts Navigator 2.0**: `RouteStackNavigator` and `RouteStackDelegate`; `PageFactory` is injected.
4. **Tabs and shell are app-owned**: 4 tab stacks + 1 overlay stack; the package knows neither tabs nor shells.
5. **The caller decides which stack**: `push` inside the tab, `pushOverlay` over the shell; no UI flags on destinations.
6. **Back is four layers**: modal → active tab Navigator → `appRouter.pop()` → OS. Pass `RootBackButtonDispatcher` explicitly.
7. **No deep links**: `routeInformationProvider` / `routeInformationParser` stay null.
8. **No loaders or `push<T>` return values**: data fetching belongs to repositories.
9. **After DB import apply, call `appRouter.reset()`**.

## What the package deliberately does not know

- Tabs, shell, tab bar
- URLs / deep links
- Data fetching / caching
- State management

## Alternatives

- **Keep go_router**: still carries URL-truth model and unused feature cost → rejected.
- **File-based routing**: weak type benefit in Dart, more generated files → rejected.
- **Navigator 1.0 + thin facade**: manual nested Navigators are harder to synchronize → rejected.
- **TanStack Router style**: URL/validated search params are unnecessary; typed Destination idea adopted → rejected.
- **`build()` on Destination**: couples to Widget/DartNative → rejected.
- **Two packages (core + Flutter adapter)**: merged because DartNative implements Flutter-compatible APIs → merged.

## Consequences

- Two dependencies removed (go_router, go_router_builder), one generator removed, 270 generated lines gone. Routing is one package (101 lines core + 179 adapter).
- Navigation is pure state and testable without pumping widgets.
- Lost: deep links, URL restoration, `redirect`, `errorBuilder` (invalid destinations are unrepresentable).
- Known limits: no `push<T>` result, no URL, no state restoration, no multi-window.
