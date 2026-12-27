//! Library repository.

import { Db } from "novelty-native";
import type { Novel } from "./types";

export async function library(): Promise<Novel[]> {
  return JSON.parse(await Db.library()) as Novel[];
}

export async function addToLibrary(novel: Novel): Promise<void> {
  await Db.upsertNovel(JSON.stringify(novel));
  await Db.addLibrary(novel.source, novel.workId);
}

export async function removeFromLibrary(
  source: string,
  workId: string,
  deleteDownloads: boolean,
): Promise<void> {
  await Db.removeLibrary(source, workId, deleteDownloads);
}
