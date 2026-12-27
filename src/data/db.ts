//! Database lifecycle, stats and backup operations.

import { Db } from "novelty-native";
import type { Stats } from "./types";

export async function openDatabase(): Promise<void> {
  await Db.open();
}

export function migrationError(): string | null {
  return Db.migrationError();
}

export async function stats(): Promise<Stats> {
  return JSON.parse(await Db.stats()) as Stats;
}

export async function backupExport(suggestedName: string): Promise<string | null> {
  return await Db.backupExport(suggestedName);
}

export async function backupExportDirect(suggestedName: string): Promise<string | null> {
  return await Db.backupExportDirect(suggestedName);
}

export async function backupImportPick(): Promise<string> {
  return await Db.backupImportPick();
}

export async function backupImportApply(pendingPath: string): Promise<void> {
  await Db.backupImportApply(pendingPath);
}

export function errorReportPath(): string | null {
  return Db.errorReportPath();
}
