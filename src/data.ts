//! Repository layer: database (Rust nshm), site network requests and pure helpers.

import { Db, Parsers } from "novelty-native";

export type Source = "narou" | "kakuyomu";

export interface Novel {
  source: Source;
  workId: string;
  title?: string | null;
  writer?: string | null;
  userId?: number | null;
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
  updatedAt?: number | null;
  isPrivate?: boolean;
}

export interface EpisodeMeta {
  index: number;
  subtitle?: string | null;
  url?: string | null;
  update?: string | null;
  revised?: string | null;
  isDownloaded?: boolean;
}

export interface NovelDetail {
  novel: Novel | null;
  episodes: EpisodeMeta[];
  inLibrary: boolean;
  lastReadEpisode?: number | null;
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

export interface DownloadSummary {
  source: Source;
  workId: string;
  successCount: number;
  failureCount: number;
  totalEpisodes: number;
  novel: Novel;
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

export const MIN_LINE_HEIGHT_WITH_RUBY = 1.3;
export const MIN_LINE_HEIGHT_WITHOUT_RUBY = 1.0;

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

export async function loadSettings(): Promise<Settings> {
  const out = { ...DEFAULT_SETTINGS };
  try {
    const tm = await Db.prefGet(SETTING_KEYS.themeMode);
    if (tm === "0") out.themeMode = "system";
    else if (tm === "1") out.themeMode = "light";
    else if (tm === "2") out.themeMode = "dark";
    else if (tm === "system" || tm === "light" || tm === "dark") out.themeMode = tm;
    const fs = await Db.prefGet(SETTING_KEYS.fontSize);
    if (fs !== null) out.fontSize = Number(fs) || out.fontSize;
    const lh = await Db.prefGet(SETTING_KEYS.lineHeight);
    if (lh !== null) out.lineHeight = Number(lh) || out.lineHeight;
    const v = await Db.prefGet(SETTING_KEYS.isVertical);
    if (v !== null) out.isVertical = v === "true" || v === "1";
    const i = await Db.prefGet(SETTING_KEYS.isIncognito);
    if (i !== null) out.isIncognito = i === "true" || i === "1";
    const p = await Db.prefGet(SETTING_KEYS.isPageFlip);
    if (p !== null) out.isPageFlip = p === "true" || p === "1";
    const r = await Db.prefGet(SETTING_KEYS.isRubyEnabled);
    if (r !== null) out.isRubyEnabled = r === "true" || r === "1";
    const o = await Db.prefGet(SETTING_KEYS.isOfflineMode);
    if (o !== null) out.isOfflineMode = o === "true" || o === "1";
  } catch (e) {
    console.log("loadSettings failed", e);
  }
  return out;
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await Db.prefSet(SETTING_KEYS[key], String(value));
}

export async function library(): Promise<Novel[]> {
  try {
    return JSON.parse(await Db.library()) as Novel[];
  } catch (e) {
    console.log("library failed", e);
    return [];
  }
}

export async function history(): Promise<Novel[]> {
  try {
    return JSON.parse(await Db.history()) as Novel[];
  } catch (e) {
    console.log("history failed", e);
    return [];
  }
}

export async function novelDetail(source: Source, workId: string): Promise<NovelDetail> {
  try {
    return JSON.parse(await Db.novel(source, workId)) as NovelDetail;
  } catch (e) {
    console.log("novel failed", e);
    return { novel: null, episodes: [], inLibrary: false };
  }
}

export async function stats(): Promise<{
  novels: number;
  library: number;
  history: number;
  contents: number;
  contentBytes: number;
}> {
  try {
    return JSON.parse(await Db.stats());
  } catch {
    return { novels: 0, library: 0, history: 0, contents: 0, contentBytes: 0 };
  }
}

export async function downloadSummaries(status: 1 | 2): Promise<DownloadSummary[]> {
  try {
    return JSON.parse(await Db.downloads(status));
  } catch {
    return [];
  }
}

export async function removeFromLibrary(
  source: Source,
  workId: string,
  deleteDownloads: boolean,
): Promise<void> {
  await Db.removeLibrary(source, workId, deleteDownloads);
}

export async function addToLibrary(novel: Novel): Promise<void> {
  await Db.upsertNovel(JSON.stringify(novel));
  await Db.addLibrary(novel.source, novel.workId);
}

export async function deleteHistory(source: Source, workId: string): Promise<void> {
  await Db.deleteHistory(source, workId);
}

export async function markPrivate(source: Source, workId: string): Promise<void> {
  await Db.markPrivate(source, workId);
}

export async function saveNovelInfo(novel: Novel): Promise<void> {
  await Db.upsertNovel(JSON.stringify(novel));
}

export async function saveToc(source: Source, workId: string, episodes: EpisodeMeta[]): Promise<void> {
  await Db.setToc(source, workId, JSON.stringify(episodes));
}

export async function recordHistory(source: Source, workId: string, episodeId: number): Promise<void> {
  await Db.addHistory(source, workId, episodeId);
}

export async function deleteEpisodeContent(
  source: Source,
  workId: string,
  episodeId: number,
): Promise<void> {
  await Db.deleteEpisodeContent(source, workId, episodeId);
}

export async function deleteDownloaded(source: Source, workId: string): Promise<void> {
  await Db.deleteDownloaded(source, workId);
}

export function buildWorkUrl(source: Source, workId: string): string {
  return source === "narou"
    ? `https://ncode.syosetu.com/${workId.toLowerCase()}/`
    : `https://kakuyomu.jp/works/${workId}`;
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

const NAROU_OF =
  "t-n-u-w-s-bg-g-k-gf-gl-nt-e-ga-l-ti-i-ir-ibl-igl-izk-its-iti-gp-dp-wp-mp-qp-yp-f-imp-r-a-ah-sa-ka-nu-ua";

export class OfflineError extends Error {
  constructor() {
    super("オフライン");
    this.name = "OfflineException";
  }
}

export class NotFoundError extends Error {
  constructor() {
    super("作品が見つかりませんでした");
    this.name = "NovelNotFoundException";
  }
}

export class RetrievalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RetrievalException";
  }
}

async function fetchText(url: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (e) {
    throw new RetrievalError(String(e));
  }
  if (!response.ok) {
    throw new RetrievalError(`HTTP ${response.status}`);
  }
  return response.text();
}

function parseJson<T>(label: string, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    throw new RetrievalError(`${label}: ${e}`);
  }
}

export async function fetchNovelInfo(source: Source, workId: string): Promise<Novel> {
  if (source === "narou") {
    const url = `https://api.syosetu.com/novelapi/api/?ncode=${encodeURIComponent(workId.toLowerCase())}&out=json&of=${NAROU_OF}`;
    const text = await fetchText(url);
    const result = parseJson("なろうAPI", () => JSON.parse(Parsers.narouApi(text)) as { allCount: number; novels: Novel[] });
    if (result.allCount === 0) throw new NotFoundError();
    if (!result.novels.length) throw new RetrievalError("APIレスポンスに作品データがありません");
    return result.novels[0];
  }
  const html = await fetchText(`https://kakuyomu.jp/works/${workId}`);
  return parseJson("カクヨム作品", () => JSON.parse(Parsers.kakuyomuWork(html, workId)) as Novel);
}

export async function fetchTocPage(
  source: Source,
  workId: string,
  page: number,
  novel?: Novel | null,
): Promise<EpisodeMeta[]> {
  if (source === "narou") {
    const ncode = workId.toLowerCase();
    const info = novel ?? (await fetchNovelInfo("narou", workId));
    if (info.novelType === 2) {
      return [{ index: 1, subtitle: info.title ?? null, url: `https://ncode.syosetu.com/${ncode}/` }];
    }
    const url = page <= 1 ? `https://ncode.syosetu.com/${ncode}/` : `https://ncode.syosetu.com/${ncode}/?p=${page}`;
    const html = await fetchText(url);
    return parseJson("なろう目次", () => JSON.parse(Parsers.narouToc(html)) as EpisodeMeta[]);
  }
  const workHtml = await fetchText(`https://kakuyomu.jp/works/${workId}`);
  const first = parseJson("カクヨム作品", () => Parsers.kakuyomuFirstEpisode(workHtml, workId));
  const tocHtml = await fetchText(`https://kakuyomu.jp/works/${workId}/episodes/${first}/episode_sidebar`);
  const all = parseJson("カクヨム目次", () => JSON.parse(Parsers.kakuyomuToc(tocHtml)) as EpisodeMeta[]);
  const start = (page - 1) * 100;
  return all.slice(start, start + 100);
}

const HYBRID_EMPTY = '{"txt":"","rb":[]}';

function isDownloadedContent(content: string | null | undefined): boolean {
  return !!content && content !== "[]" && content !== HYBRID_EMPTY;
}

export interface EpisodeContent {
  hybrid: string;
  fallback?: string;
}

export async function loadEpisodeContent(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
  s: Settings,
): Promise<EpisodeContent> {
  const cached = JSON.parse(await Db.getEpisode(source, workId, episode.index)) as {
    content?: string | null;
    subtitle?: string | null;
    url?: string | null;
    revisedAt?: string | null;
  };
  const hasCache = isDownloadedContent(cached.content);
  const revised = episode.revised ?? null;

  if (s.isOfflineMode) {
    if (hasCache) return { hybrid: cached.content as string };
    throw new OfflineError();
  }
  if (hasCache && (revised === null || cached.revisedAt === revised)) {
    return { hybrid: cached.content as string };
  }

  try {
    const fetched = await fetchEpisode(source, workId, episode, novel);
    await Db.saveEpisode(
      source,
      workId,
      episode.index,
      fetched.hybrid,
      revised,
      fetched.subtitle,
      fetched.url,
      fetched.update,
    );
    return { hybrid: fetched.hybrid };
  } catch (e) {
    if (e instanceof RetrievalError || e instanceof NotFoundError) {
      if (hasCache) {
        return {
          hybrid: cached.content as string,
          fallback: "最新のエピソードを取得できませんでした。キャッシュを表示しています。",
        };
      }
      try {
        await Db.saveEpisode(source, workId, episode.index, HYBRID_EMPTY, revised, null, null, null);
      } catch (saveError) {
        console.log("save failure", saveError);
      }
      throw e;
    }
    throw e;
  }
}

async function fetchEpisode(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
): Promise<{ hybrid: string; subtitle: string | null; url: string; update: string | null }> {
  if (source === "narou") {
    const ncode = workId.toLowerCase();
    const isShort = novel?.novelType === 2;
    const url = isShort
      ? `https://ncode.syosetu.com/${ncode}/`
      : `https://ncode.syosetu.com/${ncode}/${episode.index}/`;
    const html = await fetchText(url);
    const parsed = parseJson("なろう本文", () => JSON.parse(Parsers.narouEpisode(html, isShort)) as { title?: string; index?: number; bodyHtml: string });
    const hybrid = parseJson("なろう本文解析", () => Parsers.narouBody(parsed.bodyHtml));
    return { hybrid, subtitle: parsed.title ?? null, url, update: null };
  }
  let url = episode.url ?? null;
  if (!url) {
    const toc = await fetchTocPage("kakuyomu", workId, 1, novel);
    url = toc.find((e) => e.index === episode.index)?.url ?? null;
  }
  if (!url) throw new RetrievalError("エピソードのURLが解決できません");
  const html = await fetchText(url);
  const parsed = parseJson("カクヨム本文", () => JSON.parse(Parsers.kakuyomuEpisode(html)) as { title?: string; bodyHtml: string });
  const hybrid = parseJson("カクヨム本文解析", () => Parsers.kakuyomuBody(parsed.bodyHtml));
  return { hybrid, subtitle: parsed.title ?? null, url, update: null };
}

export async function downloadSingleEpisode(
  source: Source,
  workId: string,
  episode: EpisodeMeta,
  novel: Novel | null,
): Promise<boolean> {
  const cached = JSON.parse(await Db.getEpisode(source, workId, episode.index)) as {
    content?: string | null;
    revisedAt?: string | null;
  };
  const revised = episode.revised ?? null;
  if (isDownloadedContent(cached.content) && (revised === null || cached.revisedAt === revised)) {
    return true;
  }
  try {
    const fetched = await fetchEpisode(source, workId, episode, novel);
    await Db.saveEpisode(source, workId, episode.index, fetched.hybrid, revised, fetched.subtitle, fetched.url, fetched.update);
    return true;
  } catch (e) {
    if (e instanceof RetrievalError || e instanceof NotFoundError) {
      try {
        await Db.saveEpisode(source, workId, episode.index, HYBRID_EMPTY, revised, null, null, null);
      } catch (saveError) {
        console.log("save failure", saveError);
      }
      return false;
    }
    throw e;
  }
}

export async function downloadNovel(
  source: Source,
  workId: string,
  novel: Novel,
  episodes: EpisodeMeta[],
  onProgress: (current: number, isDownloading: boolean, error?: string) => void,
): Promise<{ needsLibraryAddition: boolean; failures: number }> {
  const total = novel.generalAllNo ?? episodes.length;
  onProgress(0, true);
  let success = 0;
  let failures = 0;
  try {
    let list = episodes;
    if (!list.length) {
      list = await fetchTocPage(source, workId, 1, novel);
    }
    const revisedMap: Record<number, string | null> = {};
    for (const ep of list) revisedMap[ep.index] = ep.revised ?? null;
    for (let i = 1; i <= total; i += 1) {
      const meta = list.find((e) => e.index === i) ?? { index: i, revised: revisedMap[i] ?? null };
      const ok = await downloadSingleEpisode(source, workId, meta, novel);
      if (ok) success += 1;
      else failures += 1;
      onProgress(success, true);
    }
    onProgress(success, false, failures > 0 ? `${failures}話のダウンロードに失敗しました` : undefined);
    const detail = await novelDetail(source, workId);
    return { needsLibraryAddition: !detail.inLibrary, failures };
  } catch (e) {
    onProgress(success, false, String(e));
    throw e;
  }
}

export interface SearchInput {
  source: Source;
  word?: string;
  notword?: string;
  title?: boolean;
  ex?: boolean;
  keyword?: boolean;
  wname?: boolean;
  genreId?: string | null;
  type?: string | null;
  order?: string;
  serialStatus?: string | null;
  totalCharacterCountRange?: string | null;
}

export async function searchNovels(
  query: SearchInput,
  page: number,
): Promise<{ allCount: number; novels: Novel[] }> {
  const lim = 20;
  if (query.source === "narou") {
    const params = new URLSearchParams();
    if (query.word) params.set("word", query.word);
    if (query.notword) params.set("notword", query.notword);
    if (query.title) params.set("title", "1");
    if (query.ex) params.set("ex", "1");
    if (query.keyword) params.set("keyword", "1");
    if (query.wname) params.set("wname", "1");
    if (query.genreId) params.set("genre", query.genreId);
    if (query.type) params.set("type", query.type);
    if (query.order) params.set("order", query.order);
    params.set("out", "json");
    params.set("of", NAROU_OF);
    params.set("lim", String(lim));
    params.set("st", String((page - 1) * lim + 1));
    const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
    return parseJson("なろう検索", () => JSON.parse(Parsers.narouApi(text)));
  }
  const params = new URLSearchParams();
  if (query.word) params.set("q", query.word);
  if (query.genreId) params.set("genre_name", query.genreId.toLowerCase());
  if (query.serialStatus) params.set("serial_status", query.serialStatus);
  if (query.totalCharacterCountRange) params.set("total_character_count_range", query.totalCharacterCountRange);
  if (page > 1) params.set("page", String(page));
  const html = await fetchText(`https://kakuyomu.jp/search?${params.toString()}`);
  return parseJson("カクヨム検索", () => JSON.parse(Parsers.kakuyomuSearch(html)));
}

export interface RankingFilter {
  showOnlyOngoing: boolean;
  genreId: string | null;
}

export async function fetchRankingPage(
  source: Source,
  typeId: string,
  page: number,
  filter: RankingFilter,
): Promise<{ novels: Novel[]; nextPage: number; hasMore: boolean }> {
  const lim = 20;
  if (source === "narou") {
    const order = RANKING_TYPES.narou.find((t) => t.id === typeId)?.path ?? "dailypoint";
    const out: Novel[] = [];
    let currentPage = page;
    let hasMoreOnServer = true;
    let pagesFetched = 0;
    while (out.length < lim && hasMoreOnServer && pagesFetched < 5) {
      const params = new URLSearchParams({
        order,
        out: "json",
        of: NAROU_OF,
        lim: String(lim),
        st: String((currentPage - 1) * lim + 1),
      });
      const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
      const result = parseJson("なろうランキング", () => JSON.parse(Parsers.narouApi(text)) as { novels: Novel[] });
      hasMoreOnServer = result.novels.length >= lim;
      for (const novel of result.novels) {
        if (filter.showOnlyOngoing && novel.end !== 1) continue;
        if (filter.genreId !== null && novel.genreId !== filter.genreId) continue;
        out.push(novel);
      }
      currentPage += 1;
      pagesFetched += 1;
    }
    return { novels: out, nextPage: currentPage, hasMore: hasMoreOnServer || out.length >= lim };
  }
  const path = RANKING_TYPES.kakuyomu.find((t) => t.id === typeId)?.path ?? typeId;
  const params = new URLSearchParams({ work_variation: "long" });
  if (page > 1) params.set("page", String(page));
  const html = await fetchText(`https://kakuyomu.jp/rankings/all/${path}?${params.toString()}`);
  const result = parseJson("カクヨムランキング", () => JSON.parse(Parsers.kakuyomuRanking(html)) as { hasNextPage: boolean; novels: Novel[] });
  const filtered = result.novels.filter((novel) => {
    if (filter.showOnlyOngoing && novel.end !== 1) return false;
    if (filter.genreId !== null && novel.genreId !== filter.genreId) return false;
    return true;
  });
  return { novels: filtered, nextPage: page + 1, hasMore: result.hasNextPage };
}

export async function fetchAuthorNovels(userId: number): Promise<Novel[]> {
  const params = new URLSearchParams({
    userid: String(userId),
    out: "json",
    of: NAROU_OF,
    lim: "20",
    st: "1",
  });
  const text = await fetchText(`https://api.syosetu.com/novelapi/api/?${params.toString()}`);
  const result = parseJson("作者作品", () => JSON.parse(Parsers.narouApi(text)) as { novels: Novel[] });
  return result.novels;
}

export function genreName(source: Source, genreId?: string | null): string {
  if (!genreId || genreId === "-1") return "不明";
  return GENRES[source].find((g) => g.id === genreId)?.name ?? "不明";
}

export function metaText(novel: Novel): string {
  const point = novel.allPoint;
  if (point === null || point === undefined) return "";
  if (novel.source === "narou") {
    return `${(point / 1000).toFixed(1)}k pt`;
  }
  const digits = String(point);
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ",";
    out += digits[i];
  }
  return `★${out}`;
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
