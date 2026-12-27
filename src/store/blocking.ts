//! Blocking maintenance operation label (export/import/restore).

import { signal } from "nsh";

const blockingState = signal<string | null>(null);

/** Label of a blocking maintenance operation, if one is running. */
export const blockingLabel = (): string | null => blockingState();

export function setBlocking(label: string | null): void {
  blockingState.set(label);
}
