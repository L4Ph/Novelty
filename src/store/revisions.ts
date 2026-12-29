//! What was written, for what shows it to ask Rust for it again.

import { batch, signal, type Signal } from "nsh";
import type { WorkId } from "./nav";

type Topic = "library" | "history" | "saved" | WorkId;

const counts = new Map<string, Signal<number>>();

const countOf = (topic: Topic): Signal<number> => {
  const name = typeof topic === "string" ? topic : `${topic.source}:${topic.workId}`;
  const known = counts.get(name);
  if (known) return known;
  const count = signal(0);
  counts.set(name, count);
  return count;
};

/** Reads again whatever calls it, once one of these is written. */
export const follow = (...topics: Topic[]): void => {
  for (const topic of topics) countOf(topic)();
};

export const written = (...topics: Topic[]): void =>
  batch(() => {
    for (const topic of topics) countOf(topic).update((count) => count + 1);
  });
