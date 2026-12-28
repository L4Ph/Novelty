import { describe, expect, open, test, type App } from "nsh/test";
import vectors from "./crates/tategaki-core/tests/fixtures/lean_vectors.json";

// Works 1 and 2 of lean/Main.lean, and their tables of contents.
const WORKS = ["narou:n1", "kakuyomu:k2"];
const TOC = [3, 2];

const novel = (i: number) => {
  const [source, workId] = WORKS[i].split(":");
  return {
    source,
    workId,
    title: `作品${i + 1}`,
    writer: "作者",
    userId: 1,
    story: "あらすじ",
    keyword: "異世界 転生",
    novelType: 1,
    end: 1,
    generalAllNo: TOC[i],
    lastEpisodeId: i === 0 ? 2 : null,
    viewedAt: i === 0 ? 1_700_000_000_000 : null,
  };
};

const detail = (source: string, workId: string) => {
  const i = WORKS.indexOf(`${source}:${workId}`);
  const episodes = Array.from({ length: TOC[i] }, (_, n) => ({
    index: n + 1,
    subtitle: `第${n + 1}話`,
    isDownloaded: true,
  }));
  return { novel: novel(i), episodes, inLibrary: true, lastReadEpisode: novel(i).lastEpisodeId };
};

const summary = (i: number) => ({
  source: novel(i).source,
  workId: novel(i).workId,
  successCount: 1,
  failureCount: 0,
  totalEpisodes: TOC[i],
  novel: novel(i),
});

const start = (db: Record<string, () => Promise<unknown>> = {}) =>
  open("./App.tsx", {
    platform: "android",
    height: 1600,
    modules: {
      // The system's tab bar is not drawn headless; the app's own tabs take its place.
      "nsh/mobile": { isAvailable: false },
      "novelty-native": {
        "Db.open": async () => null,
        "Db.migrationError": null,
        "Db.library": async () => JSON.stringify([novel(0), novel(1)]),
        "Db.history": async () => JSON.stringify([novel(0)]),
        "Db.novel": async (source, workId) =>
          JSON.stringify(detail(String(source), String(workId))),
        "Db.getEpisode": async () => JSON.stringify({ content: '{"txt":"本文","rb":[]}' }),
        "Db.downloads": async (status) =>
          JSON.stringify(status === 1 ? [summary(0)] : [summary(1)]),
        "Db.stats": async () =>
          JSON.stringify({ novels: 2, library: 2, history: 1, contents: 5, contentBytes: 100 }),
        "Db.prefGet": async (key) => (key === "is_offline_mode" ? "true" : null),
        "Db.prefSet": async () => null,
        "Db.addHistory": async () => null,
        ...db,
      },
    },
  });

/** The names of src/store/nav.ts on screen. */
const names = (app: App): string[] => {
  const out: string[] = [];
  const walk = (nodes: ReturnType<App["layoutTree"]>) => {
    for (const node of nodes) {
      if (/^(title|episode):/.test(node.testID ?? "") && node.frame.width > 0) {
        out.push(node.testID ?? "");
      }
      walk(node.children);
    }
  };
  walk(app.layoutTree());
  return out;
};

/** The names with the works numbered, as in the vectors. */
const shown = (app: App): string[] =>
  names(app)
    .map((id) => WORKS.reduce((s, work, i) => s.replace(work, `${i + 1}`), id))
    .sort();

interface Step {
  do: string;
  at?: string;
  work?: number;
  episode?: number;
  shows: string[];
}

const take = async (app: App, step: Step) => {
  const title = `id:title:${step.at}:${WORKS[(step.work ?? 1) - 1]}`;
  switch (step.do) {
    case "openWork":
      return app.press(title);
    case "resume":
      await app.press("role:tab[履歴]");
      return app.press(title);
    case "readMain":
      return app.press("text:/話から読む$/");
    case "readRow": {
      const row = names(app).find((name) => name.startsWith("episode:")) ?? "";
      return app.press(`id:${row.replace(/\d+$/, `${step.episode}`)} >> role:button >> nth=0`);
    }
    case "turn":
      return app.drag("label:/本文$/", { x: -80, y: 0 });
    case "settle":
      return app.wait(700); // The app does it by itself, once the reader has come in.
    case "downloads":
    case "settings":
      await app.press("role:tab[もっと]");
      return app.press(step.do === "downloads" ? "text:ダウンロード" : "text:閲覧設定");
    case "back":
      return app.back();
    default:
      throw new Error(`no such step: ${step.do}`);
  }
};

describe("what stays on screen (lean/App/Shared.lean)", () => {
  (vectors.shared as Step[][]).forEach((walk, i) =>
    test(`walk ${i + 1}: ${walk.map((step) => step.do).join(", ")}`, async () => {
      const app = await start();
      for (const step of walk) {
        await take(app, step);
        expect({ after: step.do, shows: shown(app) }).toEqual({
          after: step.do,
          shows: [...step.shows].sort(),
        });
      }
    }),
  );
});

test("a work read again moves to the top of the history, as what it now is", async () => {
  let again = false;
  const read = (i: number, episode: number, ago: number) => ({
    ...novel(i),
    lastEpisodeId: episode,
    viewedAt: Date.now() - ago,
  });
  const app = await start({
    "Db.library": async () => "[]",
    "Db.history": async () =>
      JSON.stringify(again ? [read(1, 2, 0), read(0, 3, 1)] : [read(0, 3, 1), read(1, 1, 2)]),
    "Db.addHistory": async () => {
      again = true;
    },
  });
  const rows = () => app.texts().flatMap((text) => /^(作品\d|第\d話)/.exec(text)?.[0] ?? []);
  await app.press("role:tab[履歴]");
  expect(rows()).toEqual(["作品1", "第3話", "作品2", "第1話"]);
  await app.press(`id:title:history:${WORKS[1]}`);
  await app.wait(700);
  await app.back();
  await app.back();
  await app.wait(400); // A title on its way back is drawn above the rows, out of their order.
  expect(rows()).toEqual(["作品2", "第2話", "作品1", "第3話"]);
});

test("a work that two pages of a site's list share is shown once", async () => {
  const { uniqueWorks } = await import("./src/data/catalog");
  const works = [novel(0), novel(1), { ...novel(0), title: "改題" }] as Parameters<
    typeof uniqueWorks
  >[0];
  expect(uniqueWorks(works).map((n) => n.title)).toEqual(["改題", "作品2"]);
});
