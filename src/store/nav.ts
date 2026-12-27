//! The app's single navigation stack (module level, as Navigation documents).

import { createNavStack } from "nsh/base";
import type { SearchInput, Source } from "../data";

export type Route =
  | { name: "home" }
  | { name: "detail"; source: Source; workId: string; title?: string }
  | { name: "reader"; source: Source; workId: string; episode: number }
  | { name: "search"; query: SearchInput }
  | { name: "author"; userId: number }
  | { name: "reader-settings" }
  | { name: "appearance-settings" }
  | { name: "storage" }
  | { name: "downloads" }
  | { name: "about" }
  | { name: "licenses" }
  | { name: "gallery" };

export const nav = createNavStack<Route>([{ name: "home" }]);
