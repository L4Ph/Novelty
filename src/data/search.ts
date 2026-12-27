//! Search and ranking repository.

import { Parsers } from "novelty-native";
import { RANKING_TYPES } from "./catalog";
import { fetchText, parseJson } from "./novels";
import type { Novel, RankingFilter, SearchInput, Source } from "./types";

const NAROU_OF =
  "t-n-u-w-s-bg-g-k-gf-gl-nt-e-ga-l-ti-i-ir-ibl-igl-izk-its-iti-gp-dp-wp-mp-qp-yp-f-imp-r-a-ah-sa-ka-nu-ua";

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
  const lim = 20;
  if (source === "narou") {
    const order = RANKING_TYPES.narou.find((t) => t.id === typeId)?.path ?? "dailypoint";
    const out: Novel[] = [];
    let currentPage = page;
    let hasMoreOnServer = true;
    let pagesFetched = 0;
    while (out.length < lim && hasMoreOnServer && pagesFetched < 5) {
      const params = new URLSearchParams({
        order,
        out: "json",
        of: NAROU_OF,
        lim: String(lim),
        st: String((currentPage - 1) * lim + 1),
      });
      const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
      const result = parseJson(
        "なろうランキング",
        () => JSON.parse(Parsers.narouApi(text)) as { novels: Novel[] },
      );
      hasMoreOnServer = result.novels.length >= lim;
      for (const novel of result.novels) {
        if (filter.showOnlyOngoing && novel.end !== 1) continue;
        if (filter.genreId !== null && novel.genreId !== filter.genreId) continue;
        out.push(novel);
      }
      currentPage += 1;
      pagesFetched += 1;
    }
    return { novels: out, nextPage: currentPage, hasMore: hasMoreOnServer || out.length >= lim };
  }
  const path = RANKING_TYPES.kakuyomu.find((t) => t.id === typeId)?.path ?? typeId;
  const params = new URLSearchParams({ work_variation: "long" });
  if (page > 1) params.set("page", String(page));
  const html = await fetchText(`https://kakuyomu.jp/rankings/all/${path}?${params.toString()}`);
  const result = parseJson(
    "カクヨムランキング",
    () =>
      JSON.parse(Parsers.kakuyomuRanking(html)) as { hasNextPage: boolean; novels: Novel[] },
  );
  const filtered = result.novels.filter((novel) => {
    if (filter.showOnlyOngoing && novel.end !== 1) return false;
    if (filter.genreId !== null && novel.genreId !== filter.genreId) return false;
    return true;
  });
  return { novels: filtered, nextPage: page + 1, hasMore: result.hasNextPage };
}
