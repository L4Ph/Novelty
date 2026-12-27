//! Reading history repository.

import { Db } from "novelty-native";
import type { Novel } from "./types";

export async function history(): Promise<Novel[]> {
  return JSON.parse(await Db.history()) as Novel[];
}

export async function deleteHistory(source: string, workId: string): Promise<void> {
  await Db.deleteHistory(source, workId);
}

export async function recordHistory(
  source: string,
  workId: string,
  episodeId: number,
): Promise<void> {
  await Db.addHistory(source, workId, episodeId);
}

export function historyDateLabel(viewedAt: number, now: Date): string {
  const viewed = new Date(viewedAt);
  const viewedDay = new Date(viewed.getFullYear(), viewed.getMonth(), viewed.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - viewedDay.getTime()) / 86400000);
  switch (diff) {
    case 0:
      return "今日";
    case 1:
      return "1日前";
    case 2:
      return "2日前";
    case 3:
      return "3日前";
    case 4:
      return "4日前";
    case 5:
      return "5日前";
    case 6:
      return "6日前";
    case 7:
      return "1週間前";
    default:
      return `${viewedDay.getFullYear()}年${viewedDay.getMonth() + 1}月${viewedDay.getDate()}日`;
  }
}

export function formatTimeHm(timestamp: number): string {
  const d = new Date(timestamp);
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}
