//! What the app knows of the works.
//!
//! Rust keeps them. It is asked for something once, does all of it, and answers with what is
//! another now, which goes in its place here; the screens show what is here. So what was asked for
//! is never asked for again, and only this file asks (`nsh/native-round-trip` holds it to that).

import { batch, computed, signal, untracked } from "nsh";
import { Reader, type Extent, type Opened, type TextSetting } from "novelty-reader";
import { Works, type Changes, type Saved, type Saving, type Stats } from "novelty-works";
import type { Listed, Novel, RankingInput, SearchInput, Work } from "../data";
import type { WorkId } from "./nav";
import { reloadSettings, settings } from "./settings";

export const keyOf = (work: WorkId): string => `${work.source}:${work.workId}`;

/** So many works are kept, those told of last: more than pages are open. */
const KEPT = 16;

const library = signal<Novel[]>([]);
const history = signal<Novel[]>([]);
const saved = signal<Saved | null>(null);
const saving = signal<Saving[]>([]);
const works = signal<Record<string, Work>>({});

/** The works of the library. */
export const libraryWorks = (): Novel[] => library();
/** The works that were read, the last one first. */
export const historyWorks = (): Novel[] => history();
/** The works with saved episodes, once `loadSaved` told of them. */
export const savedWorks = (): Saved | null => saved();
/** The works whose episodes are being saved, or were not all. */
export const savingWorks = (): Saving[] => saving();
export const savingOf = (work: WorkId): Saving | undefined =>
  saving().find((it) => keyOf(it) === keyOf(work));
/** What is known of a work, once `knowWork` or another told of it. */
export const workOf = (work: WorkId): Work | undefined => works()[keyOf(work)];

const inLibraryKeys = computed(() => new Set(library().map(keyOf)));
export const inLibrary = (work: WorkId): boolean => inLibraryKeys().has(keyOf(work));

/** Puts what is another now in its place. */
function apply(changes: Partial<Changes>): void {
  batch(() => {
    if (changes.library) library.set(changes.library);
    if (changes.history) history.set(changes.history);
    if (changes.saved) saved.set(changes.saved);
    if (changes.saving) saving.set(changes.saving);
    const told = Object.fromEntries((changes.works ?? []).map((work) => [keyOf(work), work]));
    if (Object.keys(told).length === 0) return;
    const others = Object.entries(untracked(works)).filter(([key]) => !(key in told));
    works.set(Object.fromEntries([...others, ...Object.entries(told)].slice(-KEPT)));
  });
}
/** Rejects after that, when not all of it was done. */
const change = async (answer: Promise<Changes>): Promise<Changes> => {
  const changes = await answer;
  apply(changes);
  if (changes.error) throw new Error(changes.error);
  return changes;
};

/** Opens what is kept. Rejects with the report when that fails. */
export async function start(): Promise<void> {
  await reloadSettings();
  await change(Works.start());
}
/** Where the report of a failed start is. */
export const reportPath = (): string | null => Works.reportPath() ?? null;

// ------------------------------------------------------------------ one work

/** Tells of a work without asking its site. */
export const knowWork = (work: WorkId) => change(Works.work(work.source, work.workId));
/** Asks the site for a work. */
export const refreshWork = (work: WorkId) => change(Works.refresh(work.source, work.workId));
/** Asks for the next part of its contents. */
export const moreContents = (work: WorkId) => change(Works.more(work.source, work.workId));
/** Asks for its contents up to an episode. */
export const contentsUpTo = (work: WorkId, episode: number) =>
  change(Works.contents(work.source, work.workId, episode));

export const addToLibrary = (work: WorkId) => change(Works.add(work.source, work.workId));
export const removeFromLibrary = (work: WorkId, withSaved: boolean) =>
  change(Works.remove(work.source, work.workId, withSaved));
export const recordReading = (work: WorkId, episode: number) =>
  change(Works.read(work.source, work.workId, episode));
export const removeFromHistory = (work: WorkId) => change(Works.unread(work.source, work.workId));

// ---------------------------------------------------------------- its episodes

export const loadSaved = () => change(Works.saved());
/** Rejects when the site does not give it. */
export const saveEpisode = (work: WorkId, episode: number) =>
  change(Works.save(work.source, work.workId, episode));
export const forgetEpisode = (work: WorkId, episode: number) =>
  change(Works.forget(work.source, work.workId, episode));
/**
 * Saves every episode; `savingOf` tells how far it is, and of those the site did not give. False
 * when it was stopped.
 */
export const saveWork = async (work: WorkId): Promise<boolean> =>
  !(await change(Works.saveAll(work.source, work.workId, apply))).stopped;
/** What is saved stays. */
export const stopSaving = (work: WorkId): void => apply(Works.stopSaving(work.source, work.workId));

/** Gets an episode to read, set as `setting` says, and what is not known of its work. */
export async function openEpisode(
  work: WorkId,
  episode: number,
  setting: TextSetting | null,
): Promise<Opened> {
  const known = untracked(() => workOf(work))?.episodes.some((it) => it.index === episode);
  const { isOfflineMode } = untracked(settings);
  const opened = await Reader.open(
    work.source,
    work.workId,
    episode,
    isOfflineMode,
    !known,
    setting,
  );
  if (opened.work) apply({ works: [opened.work] });
  return opened;
}
/** How large an open episode is, set like this. */
export const extentOf = (work: WorkId, episode: number, setting: TextSetting): Extent | null =>
  Reader.extent(work.source, work.workId, episode, setting) ?? null;
/** An open episode as it is read out. */
export const spokenOf = (work: WorkId, episode: number): string =>
  Reader.spoken(work.source, work.workId, episode);

// ------------------------------------------------ what only the page that asks shows

export const ranking = (input: RankingInput, pages: number): Promise<Listed> =>
  Works.ranking(input, pages);
export const search = (query: SearchInput, page: number): Promise<Listed> =>
  Works.search(query, page);
export const searchLibrary = (word: string): Promise<Novel[]> => Works.searchLibrary(word);
export const worksBy = (userId: number): Promise<Novel[]> => Works.author(userId);
export const stats = (): Promise<Stats> => Works.stats();

function backupName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `novelty_backup_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_v20.db`;
}
/** Where the copy is; null when the user saved none. */
export const backUp = async (): Promise<string | null> =>
  (await Works.backUp(backupName())) ?? null;
/** False when the user picked no copy. */
export async function restore(): Promise<boolean> {
  const changes = await Works.restore();
  if (!changes) return false;
  batch(() => {
    works.set({});
    apply(changes);
  });
  return true;
}
