# Multi-provider architecture (site abstraction layer)

How Novelty handles multiple novel sites (providers). Implementation follows ADR-0001.

## Three layers of master data

1. **`NovelSource` enum (identity)**: `dbId` / `label` / `baseUrl`
2. **Site-provided master data (code-defined)**: genres (`GenreMaster`) and ranking types (`RankingTypeMaster`)
3. **Registry**: `Map<NovelSource, NovelSite>`

```
lib/sites/
├── novel_source.dart            # NovelSource enum
├── novel_site.dart              # NovelSite abstraction + GenreMaster / RankingTypeMaster
├── novel_site_registry.dart     # Map<NovelSource, NovelSite>
├── narou/
│   └── narou_site.dart          # narou (master data only)
└── kakuyomu/
    └── kakuyomu_site.dart       # kakuyomu (master data + reading core + discovery)
```

## NovelSite responsibilities

| Category | Method | Description |
|---|---|---|
| Master data | `genres` / `rankingTypes` | Genre and ranking type lists |
| Reading core | `fetchNovelInfo(workId)` | Work info |
| | `fetchToc(workId)` | Table of contents (episodes) |
| | `fetchEpisode(workId, index, {url})` | Episode body (`index` is TOC sequence) |
| Discovery | `searchNovels(query)` | Keyword search |
| | `fetchRanking(rankingType, {page})` | Rankings |

Unsupported methods throw `UnsupportedError` by default (callers branch on `source`).

## Data flow

### Reading (add → TOC → body)

```
UI (NovelListTile / NovelDetailPage)
  └─ NovelRepository (branches on source)
       ├─ narou   → ApiService (narou API/HTML)
       └─ kakuyomu → KakuyomuSite (public HTML)
  └─ DB: Novels / LibraryEntries / ReadingHistory / EpisodeListEntries / EpisodeContents
       (source, work_id[, episode_id]) composite key
```

- Body cache is `EpisodeContents.content` (JSON of `List<NovelContentElement>`).
- Kakuyomu episode URLs (19-digit ID) live in `EpisodeListEntries.url`; the repository resolves them from DB when fetching the body.

### Discovery (search / ranking)

```
ExplorePage (source switch)
  ├─ RankingController(source, rankingType)
  │    ├─ narou   → ApiService.searchNovels (order parameter)
  │    └─ kakuyomu → KakuyomuSite.fetchRanking (HTML)
  └─ NovelSearchController → branches on source for search
```

- Filter state (`RankingFilterState` / `LibraryFilterState`) holds `source` + `selectedGenreId: String?`.
- Genre lists come from the site implementation (`narou`: two-level large/small; `kakuyomu`: flat).

## Access policy (Kakuyomu)

- **robots.txt**: `KakuyomuSite` validates disallowed paths (e.g. `/read`) before requests.
- **Rate limit**: 300ms between requests (`TinyHttp.minInterval` enforces it before every attempt including retries).
- **Cache first**: bodies cached in DB (`EpisodeContents`), refetched only on revision change.

## Parser packages

| Package | Target | Input |
|---|---|---|
| `novel_parser_core` | Shared model (`NovelContentElement`) | - |
| `narou_parser` | Narou body | innerHtml of `.p-novel__text` |
| `kakuyomu_parser` | Kakuyomu body | innerHtml of `widget-episodeBody` |

The body view (`NovelContentView`) depends only on `NovelContentElement`, so adding parsers does not touch rendering.

## Docs

- HTML structure: [docs/kakuyomu_html/](../kakuyomu_html/) / [docs/narou_html/](../narou_html/)
- Provider guide: [adding_a_provider.md](adding_a_provider.md)
