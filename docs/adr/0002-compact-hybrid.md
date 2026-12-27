# ADR-0002: Compact Hybrid JSON body cache and dropping FTS

- Status: accepted (partially revised in v19)
- Date: 2026-08-20
- Related: DB bloat (v18), search redesign, novel search redesign (v19)

## Background

`episode_contents.content` stored `List<NovelContentElement>` as verbose JSON (`{"text":"...","runtimeType":"plainText"}`): about 3.5x plain text, with `episode_contents` 236MB + `episodes_search` FTS 456MB occupying 79% of the 875MB database. Backup/restore transfer and device storage became a problem, and bigram full-text search needed review for both noise and size.

Grilling settled: keep the body in one column, replace search with query-side tokenization + full scan.

## Decisions

1. **Store Hybrid JSON `{"txt":"...","rb":[{"off":int,"base":String,"ruby":String}]}` in `episode_contents.content`.** `txt` is the reading text (`PlainText.text` + `RubyText.base` + `"\n"`, the search target); `rb` stores ruby annotations by UTF-16 offset. `newLine` is `"\n"` inside `txt`, asymmetric with `rb`. Validate `txt.substring(off, off+base.length) == base`; mismatch is a `FormatException`. `len` is derived from `base.length`. The legacy `runtimeType` format stays readable via `HybridConverter.fromHybridJson`.
2. **DB migration v17→v18 converts in bulk.** Re-encode 11,077 `episode_contents` rows; `'[]'` and `'{"txt":"","rb":[]}'` count as empty/failure. Drop `episodes_search` and shadow tables; new installs do not create it. v19 removes the remaining FTS helpers and `novels_search` usage.
3. **Clean-room `wakachigaki` port on the query side** (later removed in v19, see below). Model data was generated from `yuhsak/wakachigaki` (MIT) with attribution; no FT training in the first step.
4. **Search becomes index-free full scan**: `SELECT content FROM episode_contents` → `HybridConverter.fromSql` → `txt.contains` filtered by `wakachigaki.tokenize(query).every(plain.contains)`. `episodes_search` joins/matches are removed; `_updateEpisodeSearchIndex` becomes a no-op. `novels_search` stays (2MB). Batch decoding in an `Isolate` is left as future tuning; 70ms on the main thread is accepted.
5. **No `plain` column, no `episode_rubies` child table, no body storage in `SharedPreferencesWithCache`.** Keep one `content` column; extend Hybrid `rb` with `type` for future Kenten etc. Soft wrapping stays in rendering.

## Alternatives

- **Tuple JSON `["pt","..."]`**: 48% smaller but slower search (230ms) → rejected.
- **DSL text `｜base《ruby》`**: 30% and smallest, but needs a custom parser → rejected.
- **Inverted index `search_tokens`**: 5.5M rows and migration cost → rejected.
- **Split `plain` + `ruby` columns**: splits the body concept across two columns → rejected.
- **Isar/Hive index**: extra dependency and backup surface → rejected.
- **FTS5 external content**: needs a C custom tokenizer → rejected.

## v19 revision (novel search redesign)

- Removed `novels_search` FTS5 (withdraws decision 4 for novels): library sizes are at most a few thousand, so use plain SQL `LIKE` matching on title/writer/story, ordered by `added_at DESC`.
- Removed `packages/wakachigaki` and its workspace entry (withdraws decision 3).
- Episode body search stays removed (v18) and its UI is deleted.

## Consequences

- `episode_contents` 236MB → ~123MB (-48%); `episodes_search` 456MB → 0MB; DB 875MB → ~307MB (-65%).
- `ContentConverter` delegates to `HybridConverter` and reads legacy `runtimeType`, so migration is non-destructive.
- Search relies on SQL LIKE for novels; episode body search is gone.
