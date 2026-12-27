//! History mutations and cache invalidation.

import * as data from "../data";
import { invalidateHistory } from "./revisions";

export async function deleteHistoryEntry(source: data.Source, workId: string): Promise<void> {
  await data.deleteHistory(source, workId);
  invalidateHistory();
}

export async function recordReadingHistory(
  source: data.Source,
  workId: string,
  episodeId: number,
): Promise<void> {
  await data.recordHistory(source, workId, episodeId);
  invalidateHistory();
}
