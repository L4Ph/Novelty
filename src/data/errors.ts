//! Error types and normalization into user-facing AppError values.

export class OfflineError extends Error {
  constructor() {
    super("オフライン");
    this.name = "OfflineException";
  }
}

export class NotFoundError extends Error {
  constructor() {
    super("作品が見つかりませんでした");
    this.name = "NovelNotFoundException";
  }
}

export class RetrievalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RetrievalException";
  }
}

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
  const name = e instanceof Error ? e.name : "";
  const text = detail ?? "";
  if (
    e instanceof OfflineError ||
    name === "OfflineException" ||
    text.includes("オフライン") ||
    text.includes("offline")
  ) {
    return {
      title: "オフラインです",
      message: "通信できないため取得できませんでした。保存済みの内容は閲覧できます。",
      detail,
    };
  }
  if (
    e instanceof NotFoundError ||
    name === "NovelNotFoundException" ||
    text.includes("見つかりません")
  ) {
    return {
      title: "見つかりませんでした",
      message: "作品またはデータが見つかりませんでした。",
      detail,
    };
  }
  if (e instanceof RetrievalError || name === "RetrievalException" || text.includes("HTTP ")) {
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
