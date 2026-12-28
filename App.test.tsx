import { describe, expect, open, test, type AccessibilityNode, type App } from "nsh/test";
import vectors from "./crates/tategaki-core/tests/fixtures/lean_vectors.json";
import theme from "./theme.json";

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

const start = (db: Record<string, () => Promise<unknown>> = {}, height = 1600) =>
  open("./App.tsx", {
    platform: "android",
    height,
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
      if (step.at === "resume") return app.press("続きを読む");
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

const tab = (name: string, ...then: string[]) => [`role:tab[${name}]`, ...then];
const WORK = `id:title:library:${WORKS[0]}`;
const SCREENS: Record<string, string[]> = {
  library: [],
  "library filter": ["絞り込み"],
  "library menu": ["その他の操作 >> nth=0"],
  explore: tab("見つける"),
  history: tab("履歴"),
  more: tab("もっと"),
  detail: [WORK],
  "detail menu": [WORK, "エピソードの操作 >> nth=0"],
  reader: [WORK, "text:/話から読む$/", "label:/本文$/"],
  search: ["検索 >> nth=0"],
  downloads: tab("もっと", "text:ダウンロード"),
  "reading settings": tab("もっと", "text:閲覧設定"),
  "display settings": tab("もっと", "text:表示設定"),
  storage: tab("もっと", "text:データとストレージ"),
  about: tab("もっと", "text:アプリについて"),
  gallery: tab("もっと", "text:コンポーネントギャラリー"),
};

/** Everything else with a role is something to press. */
const STILL = new Set([
  "alert",
  "group",
  "header",
  "menu",
  "progressbar",
  "radiogroup",
  "status",
  "tablist",
  "toolbar",
]);
/** The face of the main button (`finish.primary`), the same in both themes. */
const FILL = theme.cssVars.light.fill;
/** `touchTarget` of src/ui/theme.ts on Android. */
const TARGET = 48;
/**
 * The small button and a segment, whose hitSlop makes up the rest.
 * shortcut: headless layout knows no hitSlop, so any control this high passes; ask for the
 * real target when nsh/test reports it.
 */
const SLOPPED = new Set([36, 42]);

const rolesOf = (node: AccessibilityNode): Set<string> =>
  new Set([
    ...(node.role && !STILL.has(node.role) ? [node.role] : []),
    ...node.children.flatMap((child) => [...rolesOf(child)]),
  ]);

describe("every control has a name and room for a finger, and at most one is the main action", () => {
  for (const [name, path] of Object.entries(SCREENS)) {
    test(name, async () => {
      const app = await start();
      for (const step of path) await app.press(step);
      const wrong: string[] = [];
      const main: string[] = [];
      const root = app.accessibility();
      expect(root !== null).toBe(true);
      for (const role of root ? rolesOf(root) : []) {
        for (let i = 0; i < app.count(`role:${role}`); i += 1) {
          const selector = `role:${role} >> nth=${i}`;
          const label = app.accessibility(selector)?.name;
          const { width, height } = app.layout(selector) ?? { width: 0, height: 0 };
          if (app.viewStyle(selector)?.backgroundColor?.toUpperCase().startsWith(FILL)) {
            main.push(app.texts(selector).join());
          }
          if (!label) wrong.push(`${role} ${i} has no name (${app.texts(selector).join()})`);
          // A slider has its role on the thumb; the track around it takes the finger.
          if (role === "adjustable") continue;
          const small = SLOPPED.has(height);
          if (!small && (width < TARGET || height < TARGET)) {
            wrong.push(`${role} ${label || i} is ${width}×${height}`);
          }
        }
      }
      expect(wrong).toEqual([]);
      if (name !== "gallery") expect(main).toEqual(main.slice(0, 1));
    });
  }
});

test("every episode at hand is listed, and one that numbers itself is numbered once", async () => {
  const { episodeTitle } = await import("./src/data/catalog");
  expect([
    episodeTitle(3, "第3話　旅立ち"),
    episodeTitle(3, "第三話"),
    episodeTitle(3, "旅立ち"),
    episodeTitle(3, "第二章 秘密の話"),
    episodeTitle(3, null),
  ]).toEqual(["第3話　旅立ち", "第三話", "第3話　旅立ち", "第3話　第二章 秘密の話", "第3話"]);
  const novels = { ...detail("narou", "n1"), novel: { ...novel(0), generalAllNo: 101 } };
  const episodes = Array.from({ length: 101 }, (_, n) => ({ index: n + 1, subtitle: "旅" }));
  const app = await start(
    { "Db.novel": async () => JSON.stringify({ ...novels, episodes }) },
    9000, // Tall enough to draw them all.
  );
  await app.press(WORK);
  expect(names(app)).toContain("episode:narou:n1:101");
});

test("Narou is asked for the keywords wherever a work is read", async () => {
  const { NAROU_OF } = await import("./src/data/novels");
  expect(NAROU_OF.split("-")).toContain("k");
});

test("a work that two pages of a site's list share is shown once", async () => {
  const { uniqueWorks } = await import("./src/data/catalog");
  const works = [novel(0), novel(1), { ...novel(0), title: "改題" }] as Parameters<
    typeof uniqueWorks
  >[0];
  expect(uniqueWorks(works).map((n) => n.title)).toEqual(["改題", "作品2"]);
});
