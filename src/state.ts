import { signal } from "nsh";
import { createNavStack } from "nsh/base";
import { DEFAULT_SETTINGS, type Settings, type Source } from "./data";

export type Route =
  | { name: "home" }
  | { name: "detail"; source: Source; workId: string; title?: string }
  | { name: "reader"; source: Source; workId: string; episode: number }
  | { name: "search"; source: Source; word?: string }
  | { name: "reader-settings" }
  | { name: "appearance-settings" }
  | { name: "storage" }
  | { name: "downloads" }
  | { name: "about" };

export const nav = createNavStack<Route>([{ name: "home" }]);

export const settings = signal<Settings>({ ...DEFAULT_SETTINGS });

export const dataVersion = signal(0);

export function bump(): void {
  dataVersion.set(dataVersion() + 1);
}

export interface Palette {
  isDark: boolean;
  bg: string;
  surface: string;
  text: string;
  sub: string;
  border: string;
  accent: string;
  onAccent: string;
}

export const LIGHT: Palette = {
  isDark: false,
  bg: "#ffffff",
  surface: "#f6f8fa",
  text: "#1f2328",
  sub: "#57606a",
  border: "#d0d7de",
  accent: "#0969da",
  onAccent: "#ffffff",
};

export const DARK: Palette = {
  isDark: true,
  bg: "#0d1117",
  surface: "#161b22",
  text: "#e6edf3",
  sub: "#8b949e",
  border: "#30363d",
  accent: "#58a6ff",
  onAccent: "#0d1117",
};
