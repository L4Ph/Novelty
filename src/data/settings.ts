//! Settings repository.

import { Storage } from "nsh";
import type { Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  themeMode: "system",
  fontSize: 16,
  lineHeight: 1.5,
  isVertical: false,
  isIncognito: false,
  isPageFlip: false,
  isRubyEnabled: true,
  isOfflineMode: false,
  isPreview: false,
  declinedVersion: "",
};

/** Ruby is half the size of the text, and sits between the lines. */
export const MIN_LINE_HEIGHT_WITH_RUBY = 1.5;
export const MIN_LINE_HEIGHT_WITHOUT_RUBY = 1.0;

/** The app's storage keeps them, not the database: a backup is of the works, and leaves them be. */
const KEY = "settings";

export async function loadSettings(): Promise<Settings> {
  try {
    const saved = JSON.parse((await Storage.getItem(KEY)) ?? "{}") as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch (e) {
    console.log("loadSettings failed", e);
    return DEFAULT_SETTINGS;
  }
}

export const saveSettings = (settings: Settings): Promise<void> =>
  Storage.setItem(KEY, JSON.stringify(settings));
