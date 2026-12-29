//! Download progress tracking.

import { signal } from "nsh";
import { Shelf } from "novelty-native";
import * as data from "../data";
import type { WorkId } from "./nav";
import { written } from "./revisions";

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

/** Saves every episode of a work, telling how far it is. Gives how many the site did not give; null once stopped. */
export async function downloadNovel(novel: data.Novel): Promise<number | null> {
  const { source, workId } = novel;
  let stopped = false;
  let state: DownloadState = {
    source,
    workId,
    title: novel.title ?? workId,
    current: 0,
    total: novel.generalAllNo ?? 1,
    isDownloading: true,
    stop: () => {
      stopped = true;
      clearDownloadState(source, workId);
    },
  };
  const update = (change: Partial<DownloadState>) => {
    if (stopped) return; // The state may be of a download started since.
    state = { ...state, ...change };
    setDownloadState(state);
  };
  update({});
  let failures = 0;
  try {
    await Shelf.contents(source, workId, state.total);
    for (let episode = 1; episode <= state.total && !stopped; episode += 1) {
      if (await Shelf.save(source, workId, episode)) update({ current: state.current + 1 });
      else failures += 1;
    }
  } catch (e) {
    if (stopped) return null;
    update({ isDownloading: false, error: data.toAppError(e, "保存できませんでした").message });
    throw e;
  } finally {
    written("saved", novel);
  }
  if (stopped) return null;
  if (failures > 0) {
    update({ isDownloading: false, error: `${failures}話を保存できませんでした` });
  } else {
    clearDownloadState(source, workId);
  }
  return failures;
}

/** Saves one episode; false when the site does not give it. */
export async function downloadEpisode(work: WorkId, episode: number): Promise<boolean> {
  const saved = await Shelf.save(work.source, work.workId, episode);
  written("saved", work);
  return saved;
}

/** Deletes the saved text of an episode. */
export async function deleteEpisodeBody(work: WorkId, episode: number): Promise<void> {
  await Shelf.forget(work.source, work.workId, episode);
  written("saved", work);
}
