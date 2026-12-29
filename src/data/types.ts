export type {
  EpisodeMeta,
  Novel,
  SavedWork,
  SearchInput,
  Source,
  Work,
  Works,
} from "novelty-native";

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
