//! What the user is told of an error. Those of Rust are told apart by their words.

/** A normalized error the UI can show without leaking raw exception text. */
export interface AppError {
  title: string;
  message: string;
  detail?: string;
}

function rawDetail(e: unknown): string | undefined {
  if (e === null || e === undefined) return undefined;
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

/** Converts any thrown value into a Japanese summary plus technical detail. */
export function toAppError(e: unknown, fallbackTitle = "エラーが発生しました"): AppError {
  const detail = rawDetail(e);
  const text = detail ?? "";
  if (text.includes("オフライン") || text.includes("offline")) {
    return {
      title: "オフラインです",
      message: "通信できないため取得できませんでした。保存済みの内容は閲覧できます。",
      detail,
    };
  }
  if (text.includes("見つかりません")) {
    return {
      title: "見つかりませんでした",
      message: "作品またはデータが見つかりませんでした。",
      detail,
    };
  }
  if (text.includes("取得できませんでした") || text.includes("HTTP ")) {
    return {
      title: "取得できませんでした",
      message: "サーバーからデータを取得できませんでした。時間をおいて再度お試しください。",
      detail,
    };
  }
  return {
    title: fallbackTitle,
    message: "処理を完了できませんでした。時間をおいて再度お試しください。",
    detail,
  };
}

/** One-line user-facing message for a toast. */
export function errorMessage(e: unknown, fallbackTitle = "エラーが発生しました"): string {
  const app = toAppError(e, fallbackTitle);
  return `${app.title}: ${app.message}`;
}
