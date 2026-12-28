//! Novel metadata and table-of-contents repository (network + DB).

import { Db, Parsers } from "novelty-native";
import { NotFoundError, RetrievalError } from "./errors";
import type { EpisodeMeta, Novel, NovelDetail, Source } from "./types";

/** The fields asked of Narou's API: every one the parser reads. */
export const NAROU_OF =
  "t-n-u-w-s-bg-g-k-gf-gl-nt-e-ga-l-ti-i-ir-ibl-igl-izk-its-iti-gp-dp-wp-mp-qp-yp-f-imp-r-a-ah-sa-ka-nu-ua";

export async function fetchText(url: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (e) {
    throw new RetrievalError(e instanceof Error ? e.message : String(e));
  }
  if (!response.ok) {
    throw new RetrievalError(`HTTP ${response.status}`);
  }
  return response.text();
}

export function parseJson<T>(label: string, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    throw new RetrievalError(`${label}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function novelDetail(source: Source, workId: string): Promise<NovelDetail> {
  return JSON.parse(await Db.novel(source, workId)) as NovelDetail;
}

export async function saveNovelInfo(novel: Novel): Promise<void> {
  await Db.upsertNovel(JSON.stringify(novel));
}

export async function saveToc(
  source: Source,
  workId: string,
  episodes: EpisodeMeta[],
): Promise<void> {
  await Db.setToc(source, workId, JSON.stringify(episodes));
}

export async function markPrivate(source: Source, workId: string): Promise<void> {
  await Db.markPrivate(source, workId);
}

export async function fetchNovelInfo(source: Source, workId: string): Promise<Novel> {
  if (source === "narou") {
    const url = `https://api.syosetu.com/novelapi/api/?ncode=${encodeURIComponent(workId.toLowerCase())}&out=json&of=${NAROU_OF}`;
    const text = await fetchText(url);
    const result = parseJson(
      "なろうAPI",
      () => JSON.parse(Parsers.narouApi(text)) as { allCount: number; novels: Novel[] },
    );
    if (result.allCount === 0) throw new NotFoundError();
    if (!result.novels.length) throw new RetrievalError("APIレスポンスに作品データがありません");
    return result.novels[0];
  }
  const html = await fetchText(`https://kakuyomu.jp/works/${workId}`);
  return parseJson("カクヨム作品", () => JSON.parse(Parsers.kakuyomuWork(html, workId)) as Novel);
}

export async function fetchTocPage(
  source: Source,
  workId: string,
  page: number,
  novel?: Novel | null,
): Promise<EpisodeMeta[]> {
  if (source === "narou") {
    const ncode = workId.toLowerCase();
    const info = novel ?? (await fetchNovelInfo("narou", workId));
    if (info.novelType === 2) {
      return [
        { index: 1, subtitle: info.title ?? null, url: `https://ncode.syosetu.com/${ncode}/` },
      ];
    }
    const url =
      page <= 1
        ? `https://ncode.syosetu.com/${ncode}/`
        : `https://ncode.syosetu.com/${ncode}/?p=${page}`;
    const html = await fetchText(url);
    return parseJson("なろう目次", () => JSON.parse(Parsers.narouToc(html)) as EpisodeMeta[]);
  }
  const workHtml = await fetchText(`https://kakuyomu.jp/works/${workId}`);
  const first = parseJson("カクヨム作品", () => Parsers.kakuyomuFirstEpisode(workHtml, workId));
  const tocHtml = await fetchText(
    `https://kakuyomu.jp/works/${workId}/episodes/${first}/episode_sidebar`,
  );
  const all = parseJson(
    "カクヨム目次",
    () => JSON.parse(Parsers.kakuyomuToc(tocHtml)) as EpisodeMeta[],
  );
  const start = (page - 1) * 100;
  return all.slice(start, start + 100);
}

export async function fetchAuthorNovels(userId: number): Promise<Novel[]> {
  const params = new URLSearchParams({
    userid: String(userId),
    out: "json",
    of: NAROU_OF,
    lim: "20",
    st: "1",
  });
  const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
  const result = parseJson(
    "作者作品",
    () => JSON.parse(Parsers.narouApi(text)) as { novels: Novel[] },
  );
  return result.novels;
}
