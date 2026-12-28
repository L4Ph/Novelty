//! Download progress tracking.

import { signal } from "nsh";
import * as data from "../data";
import { invalidateDownloads } from "./revisions";

export interface DownloadState {
  source: data.Source;
  workId: string;
  title: string;
  current: number;
  total: number;
  isDownloading: boolean;
  error?: string;
  /** Ends it after the episode being fetched. What is saved stays. */
  stop: () => void;
}

const downloadStates = signal<Record<string, DownloadState>>({});

export function downloadKey(source: data.Source, workId: string): string {
  return `${source}:${workId}`;
}

/** Progress of a novel's download while it is running, or its last error. */
export const downloadState = (source: data.Source, workId: string): DownloadState | undefined =>
  downloadStates()[downloadKey(source, workId)];

/** Downloads currently running. */
export const activeDownloads = (): DownloadState[] =>
  Object.values(downloadStates()).filter((d) => d.isDownloading);

/** Downloads that ended with an error (kept until retried or cleared). */
export const failedDownloads = (): DownloadState[] =>
  Object.values(downloadStates()).filter((d) => !d.isDownloading && !!d.error);

function setDownloadState(state: DownloadState): void {
  downloadStates.update((map) => ({ ...map, [downloadKey(state.source, state.workId)]: state }));
}

function clearDownloadState(source: data.Source, workId: string): void {
  downloadStates.update((map) => {
    const next = { ...map };
    delete next[downloadKey(source, workId)];
    return next;
  });
}

/** Downloads a whole novel, tracking progress for the UI. Clears on success. */
export async function downloadNovel(
  novel: data.Novel,
  episodes: data.EpisodeMeta[],
): Promise<{ needsLibraryAddition: boolean; failures: number }> {
  const total = novel.generalAllNo ?? episodes.length;
  const title = novel.title ?? novel.workId;
  let stopped = false;
  const base = {
    source: novel.source,
    workId: novel.workId,
    title,
    total,
    stop: () => {
      stopped = true;
      clearDownloadState(novel.source, novel.workId);
    },
  };
  const update = (current: number, isDownloading: boolean, error?: string) => {
    if (stopped) return; // The state may be of a download started since.
    setDownloadState({ ...base, current, isDownloading, error });
  };
  update(0, true);
  try {
    const result = await data.downloadNovel(
      novel.source,
      novel.workId,
      novel,
      episodes,
      update,
      () => stopped,
    );
    if (stopped) {
      invalidateDownloads();
      return { needsLibraryAddition: false, failures: 0 };
    }
    if (result.failures > 0) {
      setDownloadState({
        ...base,
        current: total - result.failures,
        isDownloading: false,
        error: `${result.failures}話のダウンロードに失敗しました`,
      });
    } else {
      clearDownloadState(novel.source, novel.workId);
    }
    invalidateDownloads();
    return result;
  } catch (e) {
    if (stopped) return { needsLibraryAddition: false, failures: 0 };
    setDownloadState({
      ...base,
      current: downloadState(novel.source, novel.workId)?.current ?? 0,
      isDownloading: false,
      error: data.toAppError(e, "ダウンロードに失敗しました").message,
    });
    invalidateDownloads();
    throw e;
  }
}

/** Downloads one episode. */
export async function downloadEpisode(
  source: data.Source,
  workId: string,
  episode: data.EpisodeMeta,
  novel: data.Novel | null,
): Promise<boolean> {
  const ok = await data.downloadSingleEpisode(source, workId, episode, novel);
  invalidateDownloads();
  return ok;
}

/** Deletes one downloaded episode body. */
export async function deleteEpisodeBody(
  source: data.Source,
  workId: string,
  episodeId: number,
): Promise<void> {
  await data.deleteEpisodeContent(source, workId, episodeId);
  invalidateDownloads();
}

/** Clears a failed download entry. */
export function dismissFailedDownload(source: data.Source, workId: string): void {
  clearDownloadState(source, workId);
}
