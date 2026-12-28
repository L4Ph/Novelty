//! Settings repository (preferences table).

import { Db } from "novelty-native";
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
};

/** Ruby is half the size of the text, and sits between the lines. */
export const MIN_LINE_HEIGHT_WITH_RUBY = 1.5;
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
    if (out.isRubyEnabled) out.lineHeight = Math.max(out.lineHeight, MIN_LINE_HEIGHT_WITH_RUBY);
  } catch (e) {
    console.log("loadSettings failed", e);
  }
  return out;
}

export async function saveSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K],
): Promise<void> {
  await Db.prefSet(SETTING_KEYS[key], String(value));
}
