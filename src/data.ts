import { Db, Parsers } from "novelty-native";

export type Source = "narou" | "kakuyomu";

export interface Novel {
  source: Source;
  workId: string;
  title?: string | null;
  writer?: string | null;
  story?: string | null;
  novelType?: number | null;
  end?: number | null;
  genreId?: string | null;
  keyword?: string | null;
  allPoint?: number | null;
  generalAllNo?: number | null;
  addedAt?: number | null;
  lastEpisodeId?: number | null;
  viewedAt?: number | null;
}

export interface EpisodeMeta {
  index: number;
  subtitle?: string | null;
  url?: string | null;
  update?: string | null;
  revised?: string | null;
  isDownloaded?: boolean;
}

export interface Settings {
  themeMode: "system" | "light" | "dark";
  fontSize: number;
  lineHeight: number;
  isVertical: boolean;
  isIncognito: boolean;
  isPageFlip: boolean;
  isRubyEnabled: boolean;
  isOfflineMode: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  themeMode: "system",
  fontSize: 16,
  lineHeight: 1.5,
  isVertical: false,
  isIncognito: false,
  isPageFlip: false,
  isRubyEnabled: true,
  isOfflineMode: false,
};

const SETTING_KEYS: Record<keyof Settings, string> = {
  themeMode: "theme_mode",
  fontSize: "font_size",
  lineHeight: "line_height",
  isVertical: "is_vertical",
  isIncognito: "is_incognito",
  isPageFlip: "is_page_flip",
  isRubyEnabled: "is_ruby_enabled",
  isOfflineMode: "is_offline_mode",
};

export function loadSettings(): Settings {
  const out = { ...DEFAULT_SETTINGS };
  try {
    const tm = Db.prefGet(SETTING_KEYS.themeMode);
    if (tm === "0") out.themeMode = "system";
    else if (tm === "1") out.themeMode = "light";
    else if (tm === "2") out.themeMode = "dark";
    else if (tm === "system" || tm === "light" || tm === "dark") out.themeMode = tm;
    const fs = Db.prefGet(SETTING_KEYS.fontSize);
    if (fs !== null) out.fontSize = Number(fs) || out.fontSize;
    const lh = Db.prefGet(SETTING_KEYS.lineHeight);
    if (lh !== null) out.lineHeight = Number(lh) || out.lineHeight;
    const v = Db.prefGet(SETTING_KEYS.isVertical);
    if (v !== null) out.isVertical = v === "true" || v === "1";
    const i = Db.prefGet(SETTING_KEYS.isIncognito);
    if (i !== null) out.isIncognito = i === "true" || i === "1";
    const p = Db.prefGet(SETTING_KEYS.isPageFlip);
    if (p !== null) out.isPageFlip = p === "true" || p === "1";
    const r = Db.prefGet(SETTING_KEYS.isRubyEnabled);
    if (r !== null) out.isRubyEnabled = r === "true" || r === "1";
    const o = Db.prefGet(SETTING_KEYS.isOfflineMode);
    if (o !== null) out.isOfflineMode = o === "true" || o === "1";
  } catch (e) {
    console.log("loadSettings failed", e);
  }
  return out;
}

export function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  Db.prefSet(SETTING_KEYS[key], String(value));
}

export function library(): Novel[] {
  try {
    return JSON.parse(Db.library()) as Novel[];
  } catch (e) {
    console.log("library failed", e);
    return [];
  }
}

export function history(): Novel[] {
  try {
    return JSON.parse(Db.history()) as Novel[];
  } catch (e) {
    console.log("history failed", e);
    return [];
  }
}

export function novelDetail(
  source: Source,
  workId: string,
): { novel: Novel | null; episodes: EpisodeMeta[]; inLibrary: boolean } {
  try {
    return JSON.parse(Db.novel(source, workId));
  } catch (e) {
    console.log("novel failed", e);
    return { novel: null, episodes: [], inLibrary: false };
  }
}

export function stats(): { novels: number; library: number; history: number; contents: number; contentBytes: number } {
  try {
    return JSON.parse(Db.stats());
  } catch {
    return { novels: 0, library: 0, history: 0, contents: 0, contentBytes: 0 };
  }
}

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

const NAROU_OF =
  "t-n-u-w-s-bg-g-k-gf-gl-nt-e-ga-l-ti-i-ir-ibl-igl-izk-its-iti-gp-dp-wp-mp-qp-yp-f-imp-r-a-ah-sa-ka-nu-ua";

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.text();
}

export async function fetchNovelInfo(source: Source, workId: string): Promise<Novel> {
  if (source === "narou") {
    const url = `https://api.syosetu.com/novelapi/api/?ncode=${encodeURIComponent(workId.toLowerCase())}&out=json&of=${NAROU_OF}`;
    const text = await fetchText(url);
    const result = JSON.parse(Parsers.narouApi(text)) as { novels: Novel[] };
    if (!result.novels.length) throw new Error("作品が見つかりませんでした");
    return result.novels[0];
  }
  const html = await fetchText(`https://kakuyomu.jp/works/${workId}`);
  return JSON.parse(Parsers.kakuyomuWork(html, workId)) as Novel;
}

export async function fetchToc(source: Source, workId: string, novel?: Novel | null): Promise<EpisodeMeta[]> {
  if (source === "narou") {
    const ncode = workId.toLowerCase();
    const info = novel ?? (await fetchNovelInfo("narou", workId));
    if (info.novelType === 2) {
      return [
        {
          index: 1,
          subtitle: info.title ?? null,
          url: `https://ncode.syosetu.com/${ncode}/`,
        },
      ];
    }
    const html = await fetchText(`https://ncode.syosetu.com/${ncode}/`);
    return JSON.parse(Parsers.narouToc(html)) as EpisodeMeta[];
  }
  const workHtml = await fetchText(`https://kakuyomu.jp/works/${workId}`);
  const first = Parsers.kakuyomuFirstEpisode(workHtml, workId);
  const tocHtml = await fetchText(
    `https://kakuyomu.jp/works/${workId}/episodes/${first}/episode_sidebar`,
  );
  return JSON.parse(Parsers.kakuyomuToc(tocHtml)) as EpisodeMeta[];
}

export async function loadEpisodeContent(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
  settings: Settings,
): Promise<string> {
  // Cache first.
  const cached = JSON.parse(Db.getEpisode(source, workId, episode.index)) as {
    content?: string | null;
  };
  if (cached.content) {
    return Parsers.contentMarkup(cached.content, settings.isRubyEnabled);
  }
  if (settings.isOfflineMode) {
    throw new Error("オフラインモード中は未保存のエピソードを取得できません");
  }
  let hybrid: string;
  let revised: string | undefined;
  if (source === "narou") {
    const ncode = workId.toLowerCase();
    const isShort = novel?.novelType === 2;
    const url = isShort
      ? `https://ncode.syosetu.com/${ncode}/`
      : `https://ncode.syosetu.com/${ncode}/${episode.index}/`;
    const html = await fetchText(url);
    const parsed = JSON.parse(Parsers.narouEpisode(html, isShort)) as { bodyHtml: string };
    hybrid = Parsers.narouBody(parsed.bodyHtml);
    revised = episode.revised ?? undefined;
  } else {
    let url = episode.url;
    if (!url) {
      const toc = await fetchToc("kakuyomu", workId, novel);
      url = toc.find((e) => e.index === episode.index)?.url ?? undefined;
    }
    if (!url) throw new Error("エピソードのURLが解決できません");
    const html = await fetchText(url);
    const parsed = JSON.parse(Parsers.kakuyomuEpisode(html)) as { bodyHtml: string };
    hybrid = Parsers.kakuyomuBody(parsed.bodyHtml);
  }
  Db.saveEpisode(source, workId, episode.index, hybrid, revised ?? null);
  return Parsers.contentMarkup(hybrid, settings.isRubyEnabled);
}

export async function searchNovels(
  source: Source,
  word: string,
  page: number,
): Promise<{ allCount: number; novels: Novel[] }> {
  const lim = 20;
  if (source === "narou") {
    const st = (page - 1) * lim + 1;
    const params = new URLSearchParams({
      word,
      out: "json",
      of: NAROU_OF,
      lim: String(lim),
      st: String(st),
    });
    const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
    return JSON.parse(Parsers.narouApi(text));
  }
  const params = new URLSearchParams({ q: word });
  if (page > 1) params.set("page", String(page));
  const html = await fetchText(`https://kakuyomu.jp/search?${params.toString()}`);
  return JSON.parse(Parsers.kakuyomuSearch(html));
}

export async function fetchRanking(
  source: Source,
  typeId: string,
  page: number,
): Promise<{ novels: Novel[]; hasMore: boolean }> {
  if (source === "narou") {
    const lim = 20;
    const st = (page - 1) * lim + 1;
    const order = RANKING_TYPES.narou.find((t) => t.id === typeId)?.path ?? "dailypoint";
    const params = new URLSearchParams({
      order,
      out: "json",
      of: NAROU_OF,
      lim: String(lim),
      st: String(st),
    });
    const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
    const parsed = JSON.parse(Parsers.narouApi(text)) as { allCount: number; novels: Novel[] };
    return { novels: parsed.novels, hasMore: parsed.novels.length >= lim };
  }
  const path = RANKING_PATH(source, typeId);
  const params = new URLSearchParams({ work_variation: "long" });
  if (page > 1) params.set("page", String(page));
  const html = await fetchText(`https://kakuyomu.jp/rankings/all/${path}?${params.toString()}`);
  const parsed = JSON.parse(Parsers.kakuyomuRanking(html)) as {
    hasNextPage: boolean;
    novels: Novel[];
  };
  return { novels: parsed.novels, hasMore: parsed.hasNextPage };
}

function RANKING_PATH(source: Source, typeId: string): string {
  return RANKING_TYPES[source].find((t) => t.id === typeId)?.path ?? typeId;
}
