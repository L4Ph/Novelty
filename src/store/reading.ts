//! Where each work was left, for reading on while the app is open.

import type { Novel } from "../data";
import type { WorkId } from "./nav";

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

/** From here on an episode is read to its end. */
const END = 0.999;

/** Where reading goes on: the episode opened last, or the next one once that is read to its end. */
export const nextPlace = (
  work: WorkId,
  last: number,
  total: Novel["generalAllNo"],
): { episode: number; read: number } => {
  const read = leftIn(work, last);
  // shortcut: an episode of one page never counts as read; keep the last page's number when it matters.
  return read >= END && last < (total ?? 0)
    ? { episode: last + 1, read: 0 }
    : { episode: last, read };
};

/** Whether a short story was left on the way: it is read on from there, and else from its start. */
export const leftHalfway = (work: WorkId): boolean => {
  const read = leftIn(work, 1);
  return read > 0 && read < END;
};
