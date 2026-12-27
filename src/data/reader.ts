//! Episode body retrieval, cache and download repository.

import { Db, Parsers } from "novelty-native";
import { HYBRID_EMPTY, isDownloadedContent } from "./content";
import { NotFoundError, OfflineError, RetrievalError } from "./errors";
import { fetchText, fetchTocPage, novelDetail, parseJson } from "./novels";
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
  if (!url) throw new RetrievalError("エピソードのURLが解決できません");
  const html = await fetchText(url);
  const parsed = parseJson(
    "カクヨム本文",
    () => JSON.parse(Parsers.kakuyomuEpisode(html)) as { title?: string; bodyHtml: string },
  );
  const hybrid = parseJson("カクヨム本文解析", () => Parsers.kakuyomuBody(parsed.bodyHtml));
  return { hybrid, subtitle: parsed.title ?? null, url, update: null };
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
    return { hybrid: fetched.hybrid };
  } catch (e) {
    if (e instanceof RetrievalError || e instanceof NotFoundError) {
      if (hasCache) {
        return {
          hybrid: cached.content as string,
          fallback: "最新のエピソードを取得できませんでした。キャッシュを表示しています。",
        };
      }
      try {
        await Db.saveEpisode(
          source,
          workId,
          episode.index,
          HYBRID_EMPTY,
          revised,
          null,
          null,
          null,
        );
      } catch (saveError) {
        console.log("save failure", saveError);
      }
      throw e;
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
    if (e instanceof RetrievalError || e instanceof NotFoundError) {
      try {
        await Db.saveEpisode(
          source,
          workId,
          episode.index,
          HYBRID_EMPTY,
          revised,
          null,
          null,
          null,
        );
      } catch (saveError) {
        console.log("save failure", saveError);
      }
      return false;
    }
    throw e;
  }
}

export async function downloadNovel(
  source: Source,
  workId: string,
  novel: Novel,
  episodes: EpisodeMeta[],
  onProgress: (current: number, isDownloading: boolean, error?: string) => void,
): Promise<{ needsLibraryAddition: boolean; failures: number }> {
  const total = novel.generalAllNo ?? episodes.length;
  onProgress(0, true);
  let success = 0;
  let failures = 0;
  try {
    let list = episodes;
    if (!list.length) {
      list = await fetchTocPage(source, workId, 1, novel);
    }
    const revisedMap: Record<number, string | null> = {};
    for (const ep of list) revisedMap[ep.index] = ep.revised ?? null;
    for (let i = 1; i <= total; i += 1) {
      const meta = list.find((e) => e.index === i) ?? { index: i, revised: revisedMap[i] ?? null };
      const ok = await downloadSingleEpisode(source, workId, meta, novel);
      if (ok) success += 1;
      else failures += 1;
      onProgress(success, true);
    }
    onProgress(
      success,
      false,
      failures > 0 ? `${failures}話のダウンロードに失敗しました` : undefined,
    );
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
