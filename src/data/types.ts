export type {
  EpisodeMeta,
  Listed,
  Novel,
  RankingInput,
  SavedWork,
  SearchInput,
  Source,
  Work,
} from "novelty-works";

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
