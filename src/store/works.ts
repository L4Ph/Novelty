//! What the user does to a work. Rust keeps the works; here is told what to show again.

import { computed } from "nsh";
import { Shelf } from "novelty-native";
import type { WorkId } from "./nav";
import { follow, written } from "./revisions";

export async function addToLibrary(work: WorkId): Promise<void> {
  await Shelf.add(work.source, work.workId);
  written("library", work);
}

export async function removeFromLibrary(work: WorkId, withSaved: boolean): Promise<void> {
  await Shelf.remove(work.source, work.workId, withSaved);
  written("library", "saved", work);
}

export async function recordReading(work: WorkId, episode: number): Promise<void> {
  await Shelf.read(work.source, work.workId, episode);
  written("history", work);
}

export async function removeFromHistory(work: WorkId): Promise<void> {
  await Shelf.unread(work.source, work.workId);
  written("history", work);
}

const keyOf = (work: WorkId) => `${work.source}:${work.workId}`;

/** Tells which works of a list are in the library. */
export function createMarks(): (work: WorkId) => boolean {
  const keys = computed(async () => {
    follow("library");
    return new Set((await Shelf.library()).map(keyOf));
  });
  return (work) => keys()?.has(keyOf(work)) ?? false;
}
