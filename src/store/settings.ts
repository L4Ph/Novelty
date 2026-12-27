//! Settings store: optimistic updates, slider preview/commit and line-height clamp.

import { batch, setColorScheme, signal } from "nsh";
import * as data from "../data";
import { toast } from "./toasts";

const settingsState = signal<data.Settings>(data.DEFAULT_SETTINGS);
let previewSnapshot: data.Settings | null = null;

/** The settings the app runs with (tracked where read). */
export const settings = (): data.Settings => settingsState();

function applySettings(next: data.Settings): void {
  settingsState.set(next);
  setColorScheme(next.themeMode);
}

/** Loads stored settings and applies the appearance. */
export async function reloadSettings(): Promise<void> {
  applySettings(await data.loadSettings());
}

/** Updates one setting optimistically; rolls back and reports if saving fails. */
export async function updateSetting<K extends keyof data.Settings>(
  key: K,
  value: data.Settings[K],
): Promise<void> {
  previewSnapshot = null;
  const previous = settingsState();
  const next = { ...previous, [key]: value };
  if (
    key === "isRubyEnabled" &&
    value === true &&
    next.lineHeight < data.MIN_LINE_HEIGHT_WITH_RUBY
  ) {
    next.lineHeight = data.MIN_LINE_HEIGHT_WITH_RUBY;
  }
  batch(() => applySettings(next));
  try {
    await data.saveSetting(key, next[key]);
    if (next.lineHeight !== previous.lineHeight) {
      await data.saveSetting("lineHeight", next.lineHeight);
    }
  } catch (e) {
    if (settingsState()[key] === next[key]) applySettings(previous);
    toast(data.errorMessage(e, "設定を保存できませんでした"), "error");
  }
}

/** Updates a slider value locally while dragging; call commitSetting on release. */
export function previewSetting<K extends keyof data.Settings>(
  key: K,
  value: data.Settings[K],
): void {
  if (previewSnapshot === null) previewSnapshot = settingsState();
  applySettings({ ...settingsState(), [key]: value });
}

/** Saves the current value of a setting after a preview; rolls back on failure. */
export async function commitSetting<K extends keyof data.Settings>(key: K): Promise<void> {
  const snapshot = previewSnapshot;
  previewSnapshot = null;
  try {
    await data.saveSetting(key, settingsState()[key]);
  } catch (e) {
    if (snapshot !== null) applySettings(snapshot);
    toast(data.errorMessage(e, "設定を保存できませんでした"), "error");
  }
}
