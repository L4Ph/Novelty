//! Search and ranking repository.

import { Parsers } from "novelty-native";
import { RANKING_TYPES } from "./catalog";
import { fetchText, NAROU_OF, parseJson } from "./novels";
import type { Novel, RankingFilter, SearchInput, Source } from "./types";

/** Narou's API starts no list past its 2000th work. */
const NAROU_LAST_START = 2000;

export async function searchNovels(
  query: SearchInput,
  page: number,
): Promise<{ allCount: number; novels: Novel[] }> {
  const lim = 20;
  if (query.source === "narou") {
    const params = new URLSearchParams();
    if (query.word) params.set("word", query.word);
    if (query.notword) params.set("notword", query.notword);
    if (query.title) params.set("title", "1");
    if (query.ex) params.set("ex", "1");
    if (query.keyword) params.set("keyword", "1");
    if (query.wname) params.set("wname", "1");
    if (query.genreId) params.set("genre", query.genreId);
    if (query.type) params.set("type", query.type);
    if (query.order) params.set("order", query.order);
    params.set("out", "json");
    params.set("of", NAROU_OF);
    params.set("lim", String(lim));
    params.set("st", String((page - 1) * lim + 1));
    const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
    return parseJson("なろう検索", () => JSON.parse(Parsers.narouApi(text)));
  }
  const params = new URLSearchParams();
  if (query.word) params.set("q", query.word);
  if (query.genreId) params.set("genre_name", query.genreId.toLowerCase());
  if (query.serialStatus) params.set("serial_status", query.serialStatus);
  if (query.totalCharacterCountRange) {
    params.set("total_character_count_range", query.totalCharacterCountRange);
  }
  if (page > 1) params.set("page", String(page));
  const html = await fetchText(`https://kakuyomu.jp/search?${params.toString()}`);
  return parseJson("カクヨム検索", () => JSON.parse(Parsers.kakuyomuSearch(html)));
}

export async function fetchRankingPage(
  source: Source,
  typeId: string,
  page: number,
  filter: RankingFilter,
): Promise<{ novels: Novel[]; nextPage: number; hasMore: boolean }> {
  if (source === "narou") {
    const lim = 20;
    const params = new URLSearchParams({
      order: RANKING_TYPES.narou.find((t) => t.id === typeId)?.path ?? "dailypoint",
      out: "json",
      of: NAROU_OF,
      lim: String(lim),
      st: String((page - 1) * lim + 1),
    });
    if (filter.showOnlyOngoing) params.set("type", "r");
    if (filter.genreId !== null) params.set("genre", filter.genreId);
    const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
    const { novels } = parseJson(
      "なろうランキング",
      () => JSON.parse(Parsers.narouApi(text)) as { novels: Novel[] },
    );
    const hasMore = novels.length >= lim && page * lim < NAROU_LAST_START;
    return { novels, nextPage: page + 1, hasMore };
  }
  const path = RANKING_TYPES.kakuyomu.find((t) => t.id === typeId)?.path ?? typeId;
  const genre = filter.genreId?.toLowerCase() ?? "all";
  const params = new URLSearchParams({ work_variation: "long" });
  if (page > 1) params.set("page", String(page));
  const html = await fetchText(
    `https://kakuyomu.jp/rankings/${genre}/${path}?${params.toString()}`,
  );
  const result = parseJson(
    "カクヨムランキング",
    () => JSON.parse(Parsers.kakuyomuRanking(html)) as { hasNextPage: boolean; novels: Novel[] },
  );
  // Kakuyomu's rankings know no "still running".
  const novels = result.novels.filter((novel) => !filter.showOnlyOngoing || novel.end === 1);
  return { novels, nextPage: page + 1, hasMore: result.hasNextPage };
}
