//! Site catalog data and display helpers.

import type { Novel, Source } from "./types";

export const GENRES: Record<Source, { id: string; name: string }[]> = {
  narou: [
    { id: "101", name: "異世界〔恋愛〕" },
    { id: "102", name: "現実世界〔恋愛〕" },
    { id: "201", name: "ハイファンタジー〔ファンタジー〕" },
    { id: "202", name: "ローファンタジー〔ファンタジー〕" },
    { id: "301", name: "純文学〔文芸〕" },
    { id: "302", name: "ヒューマンドラマ〔文芸〕" },
    { id: "303", name: "歴史〔文芸〕" },
    { id: "304", name: "推理〔文芸〕" },
    { id: "305", name: "ホラー〔文芸〕" },
    { id: "306", name: "アクション〔文芸〕" },
    { id: "307", name: "コメディー〔文芸〕" },
    { id: "401", name: "VRゲーム〔SF〕" },
    { id: "402", name: "宇宙〔SF〕" },
    { id: "403", name: "空想科学〔SF〕" },
    { id: "404", name: "パニック〔SF〕" },
    { id: "9901", name: "童話〔その他〕" },
    { id: "9902", name: "詩〔その他〕" },
    { id: "9903", name: "エッセイ〔その他〕" },
    { id: "9904", name: "リプレイ〔その他〕" },
    { id: "9999", name: "その他〔その他〕" },
  ],
  kakuyomu: [
    { id: "LOVE_STORY", name: "恋愛" },
    { id: "ROMANCE", name: "ラブコメ" },
    { id: "FANTASY", name: "ファンタジー" },
    { id: "ACTION", name: "アクション" },
    { id: "SF", name: "SF" },
    { id: "HISTORY", name: "歴史" },
    { id: "MYSTERY", name: "ミステリー" },
    { id: "HORROR", name: "ホラー" },
    { id: "DRAMA", name: "ドラマ" },
    { id: "CRITICISM", name: "批評" },
    { id: "NONFICTION", name: "ノンフィクション" },
    { id: "OTHERS", name: "その他" },
  ],
};

export const RANKING_TYPES: Record<Source, { id: string; label: string; path: string }[]> = {
  narou: [
    { id: "d", label: "日間", path: "dailypoint" },
    { id: "w", label: "週間", path: "weeklypoint" },
    { id: "m", label: "月間", path: "monthlypoint" },
    { id: "q", label: "四半期", path: "quarterpoint" },
    { id: "all", label: "累計", path: "hyoka" },
  ],
  kakuyomu: [
    { id: "daily", label: "日間", path: "daily" },
    { id: "weekly", label: "週間", path: "weekly" },
    { id: "monthly", label: "月間", path: "monthly" },
    { id: "yearly", label: "年間", path: "yearly" },
    { id: "entire", label: "累計", path: "entire" },
  ],
};

export const NOVEL_TYPES: Record<string, string> = {
  t: "短編",
  r: "連載中",
  er: "完結済連載作品",
  re: "すべての連載作品",
  ter: "短編と完結済連載作品",
};

export const NOVEL_ORDERS: Record<string, string> = {
  new: "新着更新順",
  favnovelcnt: "ブックマーク数の多い順",
  reviewcnt: "レビュー数の多い順",
  hyoka: "総合ポイントの高い順",
  hyokaasc: "総合ポイントの低い順",
  dailypoint: "日間ポイントの高い順",
  weeklypoint: "週間ポイントの高い順",
  monthlypoint: "月間ポイントの高い順",
  quarterpoint: "四半期ポイントの高い順",
  yearlypoint: "年間ポイントの高い順",
  impressioncnt: "感想の多い順",
  hyokacnt: "評価者数の多い順",
  hyokacntasc: "評価者数の少ない順",
  weekly: "週間ユニークユーザの多い順",
  lengthdesc: "作品本文の文字数が多い順",
  lengthasc: "作品本文の文字数が少ない順",
  generalfirstup: "初回掲載順",
  ncodeasc: "Nコード昇順",
  ncodedesc: "Nコード降順",
  old: "更新が古い順",
};

export function buildWorkUrl(source: Source, workId: string): string {
  return source === "narou"
    ? `https://ncode.syosetu.com/${workId.toLowerCase()}/`
    : `https://kakuyomu.jp/works/${workId}`;
}

export function genreName(source: Source, genreId?: string | null): string {
  if (!genreId || genreId === "-1") return "不明";
  return GENRES[source].find((g) => g.id === genreId)?.name ?? "不明";
}

/** Each work once: a site's pages overlap when its order changes between two requests. */
export const uniqueWorks = (novels: Novel[]): Novel[] => [
  ...new Map(novels.map((n) => [`${n.source}:${n.workId}`, n])).values(),
];

/** How many episodes are unread, wherever it is told. A short story is one. */
export const unreadCount = (novel: Novel, lastEpisodeId = novel.lastEpisodeId): number =>
  Math.max(0, (novel.generalAllNo || 1) - (lastEpisodeId ?? 0));

/** Many writers number their episodes themselves. */
export const episodeTitle = (index: number, subtitle?: string | null): string =>
  /^(第[\d０-９〇一二三四五六七八九十百千]+|[\d０-９]+)話/.test(subtitle ?? "")
    ? (subtitle ?? "")
    : `第${index}話　${subtitle ?? ""}`.trim();

export function statusLabel(novel: Novel): string {
  if (novel.novelType === 2) return "短編";
  if (novel.end === 1) return "連載中";
  return "完結";
}

export function metaText(novel: Novel): string {
  const point = novel.allPoint;
  if (point === null || point === undefined) return "";
  const digits = String(point).replace(/\B(?=(\d{3})+$)/g, ",");
  return novel.source === "narou" ? `${digits}pt` : `★${digits}`;
}
