# Provider addition guide (Hameln, etc.)

How to add a new novel site to Novelty. Based on the Kakuyomu design (#240): adding a site means adding one parser package and one site implementation.

## Prerequisites

- The site offers public HTML or an official API.
- Respect robots.txt and add rate limiting.
- Manage episodes by table-of-contents sequence (`episodeIndex`); keep site-specific IDs in `url`.

## Steps

### 1. Add an enum value to `NovelSource`

`lib/sites/novel_source.dart`:

```dart
enum NovelSource {
  narou('narou', '小説家になろう', 'https://ncode.syosetu.com'),
  kakuyomu('kakuyomu', 'カクヨム', 'https://kakuyomu.jp'),
  hameln('hameln', 'ハーメルン', 'https://syosetu.org'), // example
  ;
  ...
}
```

### 2. Add a parser package (when the body is HTML)

Create `packages/<site>_parser/` implementing a parse function returning `novel_parser_core`'s `NovelContentElement`. Add it to the root `pubspec.yaml` `workspace:` and `dependencies:`.

### 3. Add a site implementation

Implement `NovelSite` in `lib/sites/<site>/<site>_site.dart`.

| Method | Required | Content |
|---|---|---|
| `source` / `genres` / `rankingTypes` | required | Master data |
| `fetchNovelInfo` / `fetchToc` / `fetchEpisode` | required | Reading core |
| `searchNovels` / `fetchRanking` | optional | Keep default `UnsupportedError` if unsupported |

Follow `KakuyomuSite` for access policy (robots.txt validation and rate limiting).

### 4. Register it

`lib/sites/novel_site_registry.dart`:

```dart
final Map<NovelSource, NovelSite> novelSiteRegistry = {
  NovelSource.narou: const NarouSite(),
  NovelSource.kakuyomu: KakuyomuSite(),
  NovelSource.hameln: HamelnSite(),
};
```

### 5. UI wiring

- **Explore**: add to `ExplorePage` provider switch (SegmentedButton). Tabs come from the site's `rankingTypes`.
- **Library**: add to `LibraryPage` provider filter chips (generated from `NovelSource.values`).
- **Search modal**: add to provider switch. Narou-specific filters show only when `source == narou`.

### 6. Tests

- Parser: unit tests with HTML fixtures.
- Site implementation: fixture + mock HTTP (Dio adapter) tests.
- Repository integration: add → TOC → body flow.
- `flutter analyze` 0 issues (including info) and all tests green.

### 7. Documentation

- Record HTML structure under `docs/<site>_html/` (see `docs/kakuyomu_html/`).
- Add terms to `CONTEXT.md`.

## Checklist

- [ ] robots.txt disallowed paths checked; fetched URLs are allowed
- [ ] Rate limiting (request interval) added
- [ ] Cache-first (differential fetch) works
- [ ] Existing sites (narou/kakuyomu) have zero regressions
- [ ] Lint 0 (including info) and all tests green
