//! App bootstrap after the database opens.

import { invalidateDownloads, invalidateHistory, invalidateLibrary } from "./revisions";
import { reloadSettings } from "./settings";

/** Reloads settings and invalidates domain data after the database opens. */
export async function bootstrap(): Promise<void> {
  await reloadSettings();
  invalidateLibrary();
  invalidateHistory();
  invalidateDownloads();
}
