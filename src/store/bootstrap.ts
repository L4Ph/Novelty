//! App bootstrap after the database opens.

import { written } from "./revisions";
import { reloadSettings } from "./settings";

/** Reloads the settings, and shows what is in the database now. */
export async function bootstrap(): Promise<void> {
  await reloadSettings();
  written("library", "history", "saved");
}
