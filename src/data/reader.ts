//! Episode body retrieval, cache and download repository.

import { Db, Parsers } from "novelty-native";
import { isDownloadedContent } from "./content";
import { NotFoundError, OfflineError, RetrievalError } from "./errors";
import { completeToc, fetchText, fetchTocPage, novelDetail, parseJson } from "./novels";
import type {
  DownloadSummary,
  EpisodeContent,
  EpisodeMeta,
  Novel,
  Settings,
  Source,
} from "./types";

async function fetchEpisode(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
): Promise<{ hybrid: string; subtitle: string | null; url: string; update: string | null }> {
  if (source === "narou") {
    const ncode = workId.toLowerCase();
    const isShort = novel?.novelType === 2;
    const url = isShort
      ? `https://ncode.syosetu.com/${ncode}/`
      : `https://ncode.syosetu.com/${ncode}/${episode.index}/`;
    const html = await fetchText(url);
    const parsed = parseJson(
      "なろう本文",
      () =>
        JSON.parse(Parsers.narouEpisode(html, isShort)) as {
          title?: string;
          index?: number;
          bodyHtml: string;
        },
    );
    const hybrid = parseJson("なろう本文解析", () => Parsers.narouBody(parsed.bodyHtml));
    return { hybrid, subtitle: parsed.title ?? null, url, update: null };
  }
  let url = episode.url ?? null;
  if (!url) {
    const toc = await fetchTocPage("kakuyomu", workId, 1, novel);
    url = toc.find((e) => e.index === episode.index)?.url ?? null;
  }
  if (!url) throw new RetrievalError("話のURLを取得できませんでした");
  const html = await fetchText(url);
  const parsed = parseJson(
    "カクヨム本文",
    () => JSON.parse(Parsers.kakuyomuEpisode(html)) as { title?: string; bodyHtml: string },
  );
  const hybrid = parseJson("カクヨム本文解析", () => Parsers.kakuyomuBody(parsed.bodyHtml));
  return { hybrid, subtitle: parsed.title ?? null, url, update: null };
}

const ahead = new Map<string, ReturnType<typeof fetchEpisode>>();
const aheadKey = (source: Source, workId: string, episode: EpisodeMeta) =>
  `${source}:${workId}:${episode.index}:${episode.revised ?? ""}`;

/**
 * Asks for an episode that is likely to be read next. It is kept in memory alone: a work that was
 * only looked at is not one with saved episodes.
 */
export async function fetchAhead(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
): Promise<void> {
  const key = aheadKey(source, workId, episode);
  if (ahead.has(key)) return;
  const cached = JSON.parse(await Db.getEpisode(source, workId, episode.index)) as {
    content?: string | null;
  };
  if (isDownloadedContent(cached.content)) return;
  ahead.clear();
  const text = fetchEpisode(source, workId, episode, novel);
  ahead.set(key, text);
  text.catch(() => ahead.delete(key)); // Asked for again when it is read.
}

export async function loadEpisodeContent(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
  settings: Settings,
): Promise<EpisodeContent> {
  const cached = JSON.parse(await Db.getEpisode(source, workId, episode.index)) as {
    content?: string | null;
    subtitle?: string | null;
    url?: string | null;
    revisedAt?: string | null;
  };
  const hasCache = isDownloadedContent(cached.content);
  const revised = episode.revised ?? null;

  if (settings.isOfflineMode) {
    if (hasCache) return { hybrid: cached.content as string };
    throw new OfflineError();
  }
  if (hasCache && (revised === null || cached.revisedAt === revised)) {
    return { hybrid: cached.content as string };
  }

  try {
    const fetched = await (ahead.get(aheadKey(source, workId, episode)) ??
      fetchEpisode(source, workId, episode, novel));
    // It is read while it is written down.
    Db.saveEpisode(
      source,
      workId,
      episode.index,
      fetched.hybrid,
      revised,
      fetched.subtitle,
      fetched.url,
      fetched.update,
    ).catch((e: unknown) => console.log("save failed", e));
    return { hybrid: fetched.hybrid };
  } catch (e) {
    if (hasCache && (e instanceof RetrievalError || e instanceof NotFoundError)) {
      return {
        hybrid: cached.content as string,
        fallback: "最新の本文を取得できませんでした。保存済みの本文を表示しています。",
      };
    }
    throw e;
  }
}

export async function downloadSingleEpisode(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
): Promise<boolean> {
  const cached = JSON.parse(await Db.getEpisode(source, workId, episode.index)) as {
    content?: string | null;
    revisedAt?: string | null;
  };
  const revised = episode.revised ?? null;
  if (isDownloadedContent(cached.content) && (revised === null || cached.revisedAt === revised)) {
    return true;
  }
  try {
    const fetched = await fetchEpisode(source, workId, episode, novel);
    await Db.saveEpisode(
      source,
      workId,
      episode.index,
      fetched.hybrid,
      revised,
      fetched.subtitle,
      fetched.url,
      fetched.update,
    );
    return true;
  } catch (e) {
    if (e instanceof RetrievalError || e instanceof NotFoundError) return false;
    throw e;
  }
}

export async function downloadNovel(
  source: Source,
  workId: string,
  novel: Novel,
  episodes: EpisodeMeta[],
  onProgress: (current: number, isDownloading: boolean, error?: string) => void,
  stopped: () => boolean,
): Promise<{ needsLibraryAddition: boolean; failures: number }> {
  const total = novel.generalAllNo ?? episodes.length;
  onProgress(0, true);
  let success = 0;
  let failures = 0;
  try {
    const known = await completeToc(novel, episodes);
    for (let i = 1; i <= total && !stopped(); i += 1) {
      const meta = known.get(i) ?? { index: i };
      const ok = await downloadSingleEpisode(source, workId, meta, novel);
      if (ok) success += 1;
      else failures += 1;
      onProgress(success, true);
    }
    onProgress(success, false, failures > 0 ? `${failures}話を保存できませんでした` : undefined);
    const detail = await novelDetail(source, workId);
    return { needsLibraryAddition: !detail.inLibrary, failures };
  } catch (e) {
    onProgress(success, false, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

export async function deleteEpisodeContent(
  source: Source,
  workId: string,
  episodeId: number,
): Promise<void> {
  await Db.deleteEpisodeContent(source, workId, episodeId);
}

export async function downloadSummaries(status: 1 | 2): Promise<DownloadSummary[]> {
  return JSON.parse(await Db.downloads(status)) as DownloadSummary[];
}
