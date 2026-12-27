//! App-wide domain state. Signals stay private; screens read accessors and call
//! the mutators here (Coding Guides: state ownership).

import { setColorScheme, signal } from "nsh";
import { createNavStack, ToastManager } from "nsh/base";
import * as data from "./data";
import type { EpisodeMeta, Novel, Settings, Source } from "./data";

export type SearchQuery = data.SearchInput;

export type Route =
  | { name: "home" }
  | { name: "detail"; source: Source; workId: string; title?: string }
  | { name: "reader"; source: Source; workId: string; episode: number }
  | { name: "search"; query: SearchQuery }
  | { name: "author"; userId: number }
  | { name: "reader-settings" }
  | { name: "appearance-settings" }
  | { name: "storage" }
  | { name: "downloads" }
  | { name: "about" }
  | { name: "licenses" };

/** The app's single navigation stack (module level, as Navigation documents). */
export const nav = createNavStack<Route>([{ name: "home" }]);

// ---------------------------------------------------------------- settings

const settingsState = signal<Settings>(data.DEFAULT_SETTINGS);

/** The settings the app runs with (tracked where read). */
export const settings = (): Settings => settingsState();

function applySettings(next: Settings): void {
  settingsState.set(next);
  setColorScheme(next.themeMode);
}

/** Loads stored settings and applies the appearance. */
export async function reloadSettings(): Promise<void> {
  applySettings(await data.loadSettings());
}

/** Updates one setting optimistically; rolls back and reports if saving fails. */
export async function updateSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K],
): Promise<void> {
  const previous = settingsState();
  applySettings({ ...previous, [key]: value });
  try {
    await data.saveSetting(key, value);
  } catch (e) {
    if (settingsState()[key] === value) applySettings(previous);
    toast("設定を保存できませんでした");
    console.log("save setting failed", e);
  }
}

// ---------------------------------------------------------------- revisions

const libraryRev = signal(0);
const historyRev = signal(0);
const downloadsRev = signal(0);

/** Changes whenever library entries change. */
export const libraryRevision = (): number => libraryRev();
/** Changes whenever reading history changes. */
export const historyRevision = (): number => historyRev();
/** Changes whenever stored episode bodies change. */
export const downloadsRevision = (): number => downloadsRev();

export function invalidateLibrary(): void {
  libraryRev.update((v) => v + 1);
}
export function invalidateHistory(): void {
  historyRev.update((v) => v + 1);
}
export function invalidateDownloads(): void {
  downloadsRev.update((v) => v + 1);
}

export async function addNovelToLibrary(novel: Novel): Promise<void> {
  await data.addToLibrary(novel);
  invalidateLibrary();
}

export async function removeNovelFromLibrary(
  source: Source,
  workId: string,
  deleteDownloads: boolean,
): Promise<void> {
  await data.removeFromLibrary(source, workId, deleteDownloads);
  invalidateLibrary();
  if (deleteDownloads) invalidateDownloads();
}

export async function deleteHistoryEntry(source: Source, workId: string): Promise<void> {
  await data.deleteHistory(source, workId);
  invalidateHistory();
}

export async function recordReadingHistory(
  source: Source,
  workId: string,
  episodeId: number,
): Promise<void> {
  await data.recordHistory(source, workId, episodeId);
  invalidateHistory();
}

export async function deleteEpisodeBody(
  source: Source,
  workId: string,
  episodeId: number,
): Promise<void> {
  await data.deleteEpisodeContent(source, workId, episodeId);
  invalidateDownloads();
}

// ---------------------------------------------------------------- downloads

export interface DownloadState {
  source: Source;
  workId: string;
  title: string;
  current: number;
  total: number;
  isDownloading: boolean;
  error?: string;
}

const downloadStates = signal<Record<string, DownloadState>>({});

export function downloadKey(source: Source, workId: string): string {
  return `${source}:${workId}`;
}

/** Progress of a novel's download, while it is running or after it ran. */
export const downloadState = (source: Source, workId: string): DownloadState | undefined =>
  downloadStates()[downloadKey(source, workId)];

/** Downloads currently running. */
export const activeDownloads = (): DownloadState[] =>
  Object.values(downloadStates()).filter((d) => d.isDownloading);

/** Downloads a whole novel, tracking progress for the UI. */
export async function downloadNovel(
  novel: Novel,
  episodes: EpisodeMeta[],
): Promise<{ needsLibraryAddition: boolean; failures: number }> {
  const key = downloadKey(novel.source, novel.workId);
  const total = novel.generalAllNo ?? episodes.length;
  const title = novel.title ?? novel.workId;
  const update = (current: number, isDownloading: boolean, error?: string) => {
    downloadStates.update((map) => ({
      ...map,
      [key]: {
        source: novel.source,
        workId: novel.workId,
        title,
        current,
        total,
        isDownloading,
        error,
      },
    }));
  };
  update(0, true);
  try {
    const result = await data.downloadNovel(
      novel.source,
      novel.workId,
      novel,
      episodes,
      (current, isDownloading, error) => update(current, isDownloading, error),
    );
    invalidateDownloads();
    return result;
  } catch (e) {
    update(0, false, String(e));
    invalidateDownloads();
    throw e;
  }
}

/** Downloads one episode. */
export async function downloadEpisode(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
): Promise<boolean> {
  const ok = await data.downloadSingleEpisode(source, workId, episode, novel);
  invalidateDownloads();
  return ok;
}

// ---------------------------------------------------------------- toasts

const toastManager = new ToastManager();
let toastSeq = 0;
const toastVersion = signal(0);

/** Shows a transient message. */
export function toast(message: string): void {
  toastManager.push(`toast-${++toastSeq}`, { message }, { timeout: 3200 });
  toastVersion.update((v) => v + 1);
}

/** The toasts to render, oldest first. */
export function toastEntries(): { id: string; message: string; status: "starting" | "present" | "ending" }[] {
  toastVersion();
  return toastManager.visible(4).map((entry) => ({
    id: entry.id,
    message: (entry.value as { message?: string } | null)?.message ?? "",
    status: entry.status as "starting" | "present" | "ending",
  }));
}

/** Advances toast lifetimes; call on an interval while the app runs. */
export function advanceToasts(paused = false): void {
  const advance = toastManager.advance(paused);
  if (advance.changed) toastVersion.update((v) => v + 1);
}

// ---------------------------------------------------------------- blocking

const blockingState = signal<string | null>(null);

/** Label of a blocking maintenance operation, if one is running. */
export const blockingLabel = (): string | null => blockingState();

export function setBlocking(label: string | null): void {
  blockingState.set(label);
}

// ---------------------------------------------------------------- bootstrap

/** Reloads settings and invalidates domain data after the database opens. */
export async function bootstrap(): Promise<void> {
  await reloadSettings();
  invalidateLibrary();
  invalidateHistory();
  invalidateDownloads();
}
