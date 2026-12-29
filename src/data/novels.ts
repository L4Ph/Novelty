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

let lastWork: { workId: string; html: Promise<string>; at: number } | undefined;
/** The page of a work on Kakuyomu: what is known of it and the way to its contents are both there. */
function kakuyomuWork(workId: string): Promise<string> {
  if (lastWork?.workId !== workId || Date.now() - lastWork.at > 10_000) {
    const html = fetchText(`https://kakuyomu.jp/works/${workId}`);
    lastWork = { workId, html, at: Date.now() };
    html.catch(() => {
      lastWork = undefined;
    });
  }
  return lastWork.html;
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
  const html = await kakuyomuWork(workId);
  return parseJson("カクヨム作品", () => JSON.parse(Parsers.kakuyomuWork(html, workId)) as Novel);
}

const TOC_PAGE = 100;

/** The page of Narou's table of contents an episode is on. */
export const tocPageOf = (episode: number): number => Math.ceil(episode / TOC_PAGE);

/** The first episode missing from a saved table of contents. */
export const firstMissing = (episodes: EpisodeMeta[]): number => {
  const gap = episodes.findIndex((e, i) => e.index !== i + 1);
  return (gap < 0 ? episodes.length : gap) + 1;
};

/** A page of Narou's table of contents; Kakuyomu gives all of it at once, whatever the page. */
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
  const workHtml = await kakuyomuWork(workId);
  const first = parseJson("カクヨム作品", () => Parsers.kakuyomuFirstEpisode(workHtml, workId));
  const tocHtml = await fetchText(
    `https://kakuyomu.jp/works/${workId}/episodes/${first}/episode_sidebar`,
  );
  return parseJson("カクヨム目次", () => JSON.parse(Parsers.kakuyomuToc(tocHtml)) as EpisodeMeta[]);
}

/** Saves what is missing of a work's table of contents, and gives all of it by number. */
export async function completeToc(
  novel: Novel,
  episodes: EpisodeMeta[],
): Promise<Map<number, EpisodeMeta>> {
  const total = novel.generalAllNo ?? episodes.length;
  const known = new Map(episodes.map((e) => [e.index, e]));
  for (let page = 1; page <= Math.max(1, tocPageOf(total)); page += 1) {
    const size = Math.max(1, Math.min(TOC_PAGE, total - (page - 1) * TOC_PAGE));
    if ([...known.keys()].filter((i) => tocPageOf(i) === page).length >= size) continue;
    const found = await fetchTocPage(novel.source, novel.workId, page, novel);
    await saveToc(novel.source, novel.workId, found);
    for (const e of found) known.set(e.index, e);
  }
  return known;
}

export async function fetchAuthorNovels(userId: number): Promise<Novel[]> {
  const params = new URLSearchParams({
    userid: String(userId),
    out: "json",
    of: NAROU_OF,
    lim: "500", // The most the API gives.
  });
  const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
  const result = parseJson(
    "作者作品",
    () => JSON.parse(Parsers.narouApi(text)) as { novels: Novel[] },
  );
  return result.novels;
}
