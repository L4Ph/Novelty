//! Newer versions of the app: looked for quietly at each start, and when the user asks.

import { appInfo, openUrl, signal } from "nsh";
import { checkForUpdate, downloadUpdate, installAndRestart, type AppUpdate } from "nsh/updater";
import { confirmAction, showError, toast } from "novelty-ui";
import * as data from "../data";
import { settings, updateSetting } from "./settings";

const doing = signal<string | null>(null);
/** What is being done about a newer version, if anything is. */
export const updateUnderWay = (): string | null => doing();

const PERMISSION = "ERR_NSH_UPDATE_PERMISSION_REQUIRED";

async function install(found: AppUpdate): Promise<void> {
  // From a store, or where the app cannot replace itself.
  if (!found.canInstall) {
    await openUrl(found.url);
    return;
  }
  toast(`${found.version}を受け取っています`);
  await downloadUpdate(({ received, total }) =>
    doing.set(`受け取っています… ${total ? Math.floor((received / total) * 100) : 0}%`),
  );
  await installAndRestart();
}

/** Looks for a newer version and offers it. `atStart` it says nothing else, and nothing twice. */
export async function lookForUpdate(atStart: boolean): Promise<void> {
  if (doing() !== null) return; // The updater does one thing at a time.
  const { isOfflineMode, isPreview, declinedVersion } = settings();
  if (isOfflineMode) {
    if (!atStart) toast("オフラインモード中は確認できません", "error");
    return;
  }
  doing.set("確認しています…");
  try {
    const found = await checkForUpdate(isPreview ? { channel: "preview" } : undefined).catch(
      (e) => {
        if (atStart) return null; // Nobody asked: the next start does again.
        // The release has no manifest: it is from before the app could look for one.
        if (String(e).includes("HTTP 404")) return null;
        throw e;
      },
    );
    if (!found) {
      if (!atStart) toast("新しい版はありません");
      return;
    }
    if (atStart && found.version === declinedVersion) return;
    const wanted = await confirmAction({
      title: `${found.version}に更新しますか？`,
      description: `いまの版は${appInfo().version ?? "不明"}です。ライブラリや保存した話は、そのまま残ります。`,
      confirmLabel: "更新",
    });
    if (wanted) await install(found);
    else await updateSetting("declinedVersion", found.version);
  } catch (e) {
    await showError(
      (e as { code?: string }).code === PERMISSION
        ? {
            title: "インストールの許可が必要です",
            message:
              "Androidの設定でNoveltyに「不明なアプリのインストール」を許可してから、もう一度更新してください。",
          }
        : data.toAppError(e, "更新できませんでした"),
    );
  } finally {
    doing.set(null);
  }
}
