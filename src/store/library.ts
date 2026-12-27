//! Library mutations and cache invalidation.

import * as data from "../data";
import { invalidateDownloads, invalidateLibrary } from "./revisions";

export async function addNovelToLibrary(novel: data.Novel): Promise<void> {
  await data.addToLibrary(novel);
  invalidateLibrary();
}

export async function removeNovelFromLibrary(
  source: data.Source,
  workId: string,
  deleteDownloads: boolean,
): Promise<void> {
  await data.removeFromLibrary(source, workId, deleteDownloads);
  invalidateLibrary();
  if (deleteDownloads) invalidateDownloads();
}
