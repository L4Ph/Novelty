//! Revision counters that invalidate cached reads across domain stores.

import { signal } from "nsh";

const libraryRev = signal(0);
const historyRev = signal(0);
const downloadsRev = signal(0);

export const libraryRevision = (): number => libraryRev();
export const historyRevision = (): number => historyRev();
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
