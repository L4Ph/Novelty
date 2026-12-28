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
  globalPoint?: number | null;
  dailyPoint?: number | null;
  weeklyPoint?: number | null;
  monthlyPoint?: number | null;
  quarterPoint?: number | null;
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
  totalEpisodes: number;
  novel: Novel;
}

export interface EpisodeContent {
  hybrid: string;
  fallback?: string;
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

export interface RankingFilter {
  showOnlyOngoing: boolean;
  genreId: string | null;
}

export interface Stats {
  novels: number;
  library: number;
  history: number;
  contents: number;
  contentBytes: number;
}
