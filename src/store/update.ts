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
  toast(`バージョン${found.version}をダウンロードしています`);
  await downloadUpdate(({ received, total }) =>
    doing.set(`ダウンロード中… ${total ? Math.floor((received / total) * 100) : 0}%`),
  );
  await installAndRestart();
}

/** Looks for a newer version and offers it. `atStart` it says nothing else, and nothing twice. */
export async function lookForUpdate(atStart: boolean): Promise<void> {
  if (doing() !== null) return; // The updater does one thing at a time.
  const { isOfflineMode, isPreview, declinedVersion } = settings();
  if (isOfflineMode) {
    if (!atStart) toast("オフラインモード中は更新を確認できません", "error");
    return;
  }
  doing.set("確認中…");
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
      if (!atStart) toast("お使いのバージョンは最新です");
      return;
    }
    if (atStart && found.version === declinedVersion) return;
    const wanted = await confirmAction({
      title: `バージョン${found.version}に更新しますか？`,
      description: `現在のバージョンは${appInfo().version ?? "不明"}です。ライブラリや保存した話はそのまま残ります。`,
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
              "Androidの設定でNoveltyの「不明なアプリのインストール」を許可してから、もう一度お試しください。",
          }
        : data.toAppError(e, "更新できませんでした"),
    );
  } finally {
    doing.set(null);
  }
}
