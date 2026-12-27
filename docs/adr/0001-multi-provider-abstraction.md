# ADR-0001: Site abstraction layer for multiple providers

- Status: accepted
- Date: 2026-08-02
- Related: epic #240 (Kakuyomu support)

## Background

Novelty was designed only for 小説家になろう, with the domain model, DB schema and routing deeply tied to the unique N-code (`ncode`). Adding Kakuyomu (#240) and future sites such as Hameln required a provider-independent design where adding a site means adding one package and one site implementation.

Kakuyomu has no official API; it is supported by fetching and parsing public HTML only (Q2).

## Decisions

1. **Introduce a `NovelSource` enum** identifying sites by `dbId` / `label` / `baseUrl`. DB, models and routing use the composite key `NovelSource` + `workId`.
2. **Add a site abstraction layer (`lib/sites/`)**:
   - `NovelSite`: master data (`genres` / `rankingTypes`), reading core (`fetchNovelInfo` / `fetchToc` / `fetchEpisode`) and discovery (`searchNovels` / `fetchRanking`).
   - Registry `defaultNovelSiteRegistry: Map<NovelSource, NovelSite>` (injectable as `AppServices.sites`).
   - Unsupported methods throw `UnsupportedError` by default.
3. **DB migration v16→v17 (non-destructive).** Migrate all tables to composite keys `(source, work_id[, episode_id])`, keeping existing data as `source='narou'`. Generalize genres from `INTEGER` to `TEXT` (`genreId`).
4. **Kakuyomu episodes use the TOC sequence (`episodeIndex`)**; keep the 19-digit global ID in `url`.
5. **Keep using `ApiService` for narou**; `NarouSite` holds master data only (prioritize zero narou regressions in P1–P3; can be merged into the site implementation later).

## Alternatives

- **Extend `ApiService` directly**: site-specific logic concentrates in one class and branches grow with each provider → rejected.
- **Hide Kakuyomu behind a feature flag**: Q10 decided full release → rejected.

## Consequences

- Narou behavior stays unchanged (zero regressions).
- Adding Kakuyomu needs only a parser package + site implementation + registry entry.
- See [docs/architecture/adding_a_provider.md](../architecture/adding_a_provider.md) for adding providers.
