# CONTEXT — Novelty domain glossary

This file defines the domain language of Novelty (a novel viewer).
Agents and developers should use this vocabulary.

## Terms

### NovelSource (site kind)

Identifies a novel provider site. Holds `dbId` / `label` / `baseUrl`.

| enum | dbId | label | baseUrl |
|---|---|---|---|
| `narou` | `narou` | 小説家になろう | `https://ncode.syosetu.com` |
| `kakuyomu` | `kakuyomu` | カクヨム | `https://kakuyomu.jp` |

- **Avoid**: confusing "provider" with "site" (both are used in the project, but the code type is `NovelSource`).
- The DB `source` column stores `dbId` (same as the enum name).

### workId (site-wide work ID)

A work ID unique within a `NovelSource`. Narou uses the N-code (e.g. `n1234ab`); Kakuyomu uses the work ID (e.g. `16818023211929539879`).
- The DB composite primary key is `(source, work_id)`.
- Narou's `ncode` field has the same value as `workId` (kept for compatibility).

### episodeIndex (episode number)

Kakuyomu has a 19-digit global episode ID, but **inside the app episodes are managed as a 1-based table-of-contents sequence**.
The model field is `Episode.index` / the DB column is `episode_id`.
- **Avoid**: treating Kakuyomu's episode ID directly as `episodeId` (keep it as `url` for URL resolution).

### NovelSite (site implementation)

An implementation per `NovelSource`. Provides master data (`genres` / `rankingTypes`) and the reading core (`fetchNovelInfo` / `fetchToc` / `fetchEpisode`), plus discovery (`searchNovels` / `fetchRanking`).
Managed by the registry `novelSiteRegistry` (`Map<NovelSource, NovelSite>`).
The app root provides it as `AppServices.sites`.

- Narou fetching is handled by the legacy `ApiService`; the site implementation (`NarouSite`) only holds master data.

### genreId (genre ID)

A **string** genre ID shared across sites. Narou uses `"101"` etc.; Kakuyomu uses `"FANTASY"` etc.
Display names come from the site implementation's `GenreMaster`.
- **Avoid**: treating genres as `int` (generalized to `genre` → `genreId: String` in P1).

### Master Data

Genre (`GenreMaster`) and ranking type (`RankingTypeMaster`) definitions provided by the site implementation in code.

### Hybrid (episode body cache format)

The persistence format of `episode_contents.content` (`ContentConverter` / `hybrid_converter`). `txt` is the reading text formed by concatenating `PlainText.text` + `RubyText.base` + `"\n"` (search target); `rb` is an annotation array of `[{"type":String,"off":int,"base":String,"ruby"?:String,"mark"?:String}]` (`type` defaults to `"ruby"`; `"kenten"` carries `mark` for emphasis dots). `newLine` is represented as `"\n"` inside `txt`. The legacy `runtimeType` format is also readable.

- **Avoid**: physically materializing the `plain` column or normalizing into a child table `episode_rubies` (keep the body concept in one column).

## Key decisions (see ADRs)

- Multi-provider abstraction: [ADR-0001](./docs/adr/0001-multi-provider-abstraction.md)
- Hybrid JSON and dropping FTS: [ADR-0002](./docs/adr/0002-compact-hybrid.md)
- In-house `tiny_router`: [ADR-0003](./docs/adr/0003-in-house-router.md)
- In-house `tiny_state`: [ADR-0004](./docs/adr/0004-in-house-state.md)
- Moving from Flutter to Rust core + wgpu: [ADR-0005](./docs/adr/0005-rust-wgpu-core.md), ledger [docs/migration/to-nsh.yaml](./docs/migration/to-nsh.yaml)
- Moving the shell to NSH and rewriting fully (TSX + Rust mixed, Canvas reader, iOS/Android): [ADR-0006](./docs/adr/0006-nsh-shell.md)
- Kakuyomu has no official API; public HTML fetching/parsing only (respects robots.txt)
- Phases (P1–P4): epic #240
