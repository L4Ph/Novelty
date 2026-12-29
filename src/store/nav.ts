//! The app's single navigation stack (module level, as Navigation documents), and the names of
//! the views that stay on screen while the pages around them change.
//! lean/App/Shared.lean proves what these names and routes guarantee, and App.test.tsx replays
//! its walks on the app.

import { createNavStack } from "nsh/base";
import type { Novel, Source } from "../data";

/** The lists of works. Home holds three of them at once, so a title is named with its place. */
export type Place = "library" | "explore" | "history" | "author" | "downloads";

export interface WorkId {
  source: Source;
  workId: string;
}

export type Route =
  | { name: "home" }
  /** `novel` is what the list it was opened from knows. */
  | {
      name: "detail";
      source: Source;
      workId: string;
      title: string;
      place: Place;
      novel?: Novel;
    }
  /** `place` is unset when the episode was opened from its row. */
  | { name: "reader"; source: Source; workId: string; episode: number; place?: Place }
  | { name: "author"; userId: number }
  | { name: "reader-settings" }
  | { name: "appearance-settings" }
  | { name: "storage" }
  | { name: "downloads" }
  | { name: "about" }
  | { name: "licenses" }
  | { name: "license"; title: string; texts: string[] }
  | { name: "gallery" };

export const nav = createNavStack<Route>([{ name: "home" }]);

export const titleKey = (work: WorkId, place: Place): string =>
  `title:${place}:${work.source}:${work.workId}`;

export const episodeKey = (work: WorkId, episode: number): string =>
  `episode:${work.source}:${work.workId}:${episode}`;

type TitledWork = WorkId & { title?: string | null };

const detailRoute = (work: TitledWork, place: Place, novel?: Novel): Route => ({
  name: "detail",
  source: work.source,
  workId: work.workId,
  title: work.title ?? "タイトルなし",
  place,
  novel,
});

/** Opens a work's page from its title at `place`. */
export const openWork = (work: TitledWork, place: Place, novel?: Novel): void =>
  nav.push(detailRoute(work, place, novel));

/** Opens the episode the user stopped at, or the work's page when there is none. */
export function resumeWork(novel: Novel, place: Place): void {
  if (!novel.lastEpisodeId) {
    openWork(novel, place, novel);
    return;
  }
  const reader: Route = {
    name: "reader",
    source: novel.source,
    workId: novel.workId,
    episode: novel.lastEpisodeId,
    place,
  };
  nav.push(reader);
  // The work's page goes below once the reader has come in (300 ms), so back leads to the
  // table of contents. Pushed first, it would flash by and take the title's place.
  setTimeout(() => {
    const routes = nav.routes();
    const at = routes.indexOf(reader);
    if (at > 0) {
      nav.setRoutes([
        ...routes.slice(0, at),
        detailRoute(novel, place, novel),
        ...routes.slice(at),
      ]);
    }
  }, 600);
}
