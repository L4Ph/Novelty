//! Hybrid JSON helpers: cache validity and accessible plain text.

export const HYBRID_EMPTY = '{"txt":"","rb":[]}';

export function isDownloadedContent(content: string | null | undefined): boolean {
  return !!content && content !== "[]" && content !== HYBRID_EMPTY;
}

interface RubySpan {
  off: number;
  base: string;
  ruby?: string;
  mark?: string;
  type: "ruby" | "kenten";
}

interface Hybrid {
  txt?: string;
  rb?: { type?: string; off?: number; base?: string; ruby?: string; mark?: string }[];
}

function legacyElements(
  items: unknown[],
): { kind: string; text?: string; base?: string; ruby?: string }[] {
  const out: { kind: string; text?: string; base?: string; ruby?: string }[] = [];
  for (const raw of items) {
    if (raw === null || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const kind = String(item.runtimeType ?? "");
    if (kind === "plainText") out.push({ kind, text: String(item.text ?? "") });
    else if (kind === "rubyText")
      out.push({ kind, base: String(item.base ?? ""), ruby: String(item.ruby ?? "") });
    else if (kind === "kenten") out.push({ kind, base: String(item.base ?? "") });
    else if (kind === "newLine") out.push({ kind, text: "\n" });
  }
  return out;
}

/** Plain reading text with ruby as `親文字（読み）`; kenten stays as the base text. */
export function accessibleText(hybrid: string): string {
  if (!hybrid) return "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(hybrid);
  } catch {
    return "";
  }
  if (Array.isArray(parsed)) {
    return legacyElements(parsed)
      .map((e) => {
        if (e.kind === "plainText" || e.kind === "newLine") return e.text ?? "";
        if (e.kind === "rubyText") return `${e.base ?? ""}（${e.ruby ?? ""}）`;
        return e.base ?? "";
      })
      .join("");
  }
  const value = parsed as Hybrid;
  const txt = value.txt ?? "";
  const spans: RubySpan[] = (value.rb ?? [])
    .map((item) => ({
      off: item.off ?? 0,
      base: item.base ?? "",
      ruby: item.ruby,
      mark: item.mark,
      type: item.type === "kenten" ? ("kenten" as const) : ("ruby" as const),
    }))
    .sort((a, b) => a.off - b.off);
  let out = "";
  let cursor = 0;
  for (const span of spans) {
    if (span.off < cursor || span.off > txt.length) continue;
    out += txt.slice(cursor, span.off);
    if (span.type === "ruby") {
      out += span.ruby ? `${span.base}（${span.ruby}）` : span.base;
    } else {
      out += span.base;
    }
    cursor = span.off + span.base.length;
  }
  out += txt.slice(cursor);
  return out;
}
