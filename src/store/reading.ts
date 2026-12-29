//! An episode's text, and where each work was left, for reading on while the app is open.

import * as data from "../data";
import type { Novel } from "../data";
import { invalidateDownloads } from "./revisions";
import type { WorkId } from "./nav";

export interface EpisodeText {
  episode: number;
  novel: data.Novel | null;
  episodes: data.EpisodeMeta[];
  content: string;
  error: data.AppError | null;
  /** Why the text is an older one. */
  fallback: string | null;
}

/**
 * The text of an episode, saved or asked for, with the part of the table of contents it is in:
 * `known`, unless the episode is past it.
 */
export async function loadEpisode(
  { source, workId }: WorkId,
  episode: number,
  settings: data.Settings,
  known?: Pick<EpisodeText, "novel" | "episodes">,
): Promise<EpisodeText> {
  let d: Pick<EpisodeText, "novel" | "episodes"> = known ?? { novel: null, episodes: [] };
  const about = () => ({ episode, novel: d.novel, episodes: d.episodes });
  try {
    if (!d.episodes.some((e) => e.index === episode)) d = await data.novelDetail(source, workId);
    if (!settings.isOfflineMode && d.novel && !d.episodes.some((e) => e.index === episode)) {
      try {
        await data.saveToc(
          source,
          workId,
          await data.fetchTocPage(source, workId, data.tocPageOf(episode), d.novel),
        );
        d = await data.novelDetail(source, workId);
        invalidateDownloads();
      } catch (e) {
        console.log("toc failed", e); // The number alone still finds most bodies.
      }
    }
    const meta = d.episodes.find((e) => e.index === episode) ?? { index: episode };
    const { hybrid, fallback } = await data.loadEpisodeContent(
      source,
      workId,
      meta,
      d.novel,
      settings,
    );
    return { ...about(), content: hybrid, error: null, fallback: fallback ?? null };
  } catch (e) {
    const error = data.toAppError(e, "本文を読み込めませんでした");
    return { ...about(), content: "", error, fallback: null };
  }
}

const left: Record<string, { episode: number; read: number } | undefined> = {};

const keyOf = (work: WorkId) => `${work.source}:${work.workId}`;

/** `read` is how much of the episode is read, 0 to 1. */
export const leaveAt = (work: WorkId, episode: number, read: number): void => {
  left[keyOf(work)] = { episode, read };
};

export const leftIn = (work: WorkId, episode: number): number => {
  const at = left[keyOf(work)];
  return at?.episode === episode ? at.read : 0;
};

/** Where reading goes on: the episode opened last, or the next one once that is read to its end. */
export const nextPlace = (
  work: WorkId,
  last: number,
  total: Novel["generalAllNo"],
): { episode: number; read: number } => {
  const read = leftIn(work, last);
  // shortcut: an episode of one page never counts as read; keep the last page's number when it matters.
  return read >= 0.999 && last < (total ?? 0)
    ? { episode: last + 1, read: 0 }
    : { episode: last, read };
};
