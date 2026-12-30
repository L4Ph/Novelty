import {
  describe,
  expect,
  open,
  test,
  type AccessibilityNode,
  type App,
  type ClockOptions,
} from "nsh/test";
import vectors from "./lean/vectors.json";
import type { Settings } from "./src/data";
import licenses from "./assets/licenses.json";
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
  totalEpisodes: TOC[i],
  novel: novel(i),
});

type Network = NonNullable<Parameters<typeof open>[1]>["network"];

type Id = [source: string, workId: string];
type Answer = Promise<unknown>;
/**
 * What is kept and what the site does, in place of the database and the network. What changes
 * something may answer with why not all of it was done.
 */
interface Kept {
  library?: () => Answer;
  searchLibrary?: (word: string) => Answer;
  history?: () => Answer;
  work?: (...work: Id) => Answer;
  refresh?: (...work: Id) => Answer;
  contents?: (...of: [...Id, upTo: number]) => Answer;
  add?: (...work: Id) => Answer;
  remove?: (...work: Id) => Answer;
  read?: (...of: [...Id, episode: number]) => Answer;
  unread?: (...work: Id) => Answer;
  save?: (...of: [...Id, episode: number]) => Answer;
  /** How far saving every episode came. */
  saveAll?: (...work: Id) => object;
  /** `null` for those of the app: the text is had from the network, set and drawn. */
  open?: ((...of: [...Id, episode: number]) => Answer) | null;
  /** The newer version of the app that a channel has; nothing is newer when left out. */
  newer?: (channel: string | undefined) => Answer;
  install?: () => Answer;
}

const start = (
  kept: Kept = {},
  height = 1600,
  network: Network = null,
  settings: Partial<Settings> = { isOfflineMode: true },
  clock: ClockOptions | null = null,
) => {
  const {
    library = async () => [novel(0), novel(1)],
    history = async () => [novel(0)],
    work = async (source, workId) => detail(source, workId),
    open: opened = async () => ({ empty: false, outdated: false }),
  } = kept;
  const known = async (source: string, workId: string) => ({
    source,
    workId,
    ...((await work(source, workId)) as object),
  });
  const all = async (...works: unknown[]) => ({
    library: await library(),
    history: await history(),
    works,
  });
  /** Does something to a work, and tells what is another now, as the app does. */
  const change =
    (act?: (...args: never[]) => Answer) =>
    async (...args: unknown[]) => {
      const error = await (act as ((...args: unknown[]) => Answer) | undefined)?.(...args);
      const now = await all(await known(args[0] as string, args[1] as string));
      return typeof error === "string" ? { ...now, error } : now;
    };
  const save = async (...of: unknown[]) => {
    const got = await (kept.save as ((...of: unknown[]) => Answer) | undefined)?.(...of);
    if (got === false) throw new Error("not given");
  };
  return open("./App.tsx", {
    platform: "android",
    clock,
    height,
    network,
    storage: { settings: JSON.stringify(settings) },
    modules: {
      "novelty-works": {
        "Works.start": async () => all(),
        "Works.searchLibrary": async (...args: unknown[]) =>
          kept.searchLibrary?.(...(args as [string])) ?? [],
        "Works.stats": async () => ({
          novels: 2,
          library: 2,
          history: 1,
          contents: 5,
          contentBytes: 100,
        }),
        "Works.saved": async () => ({
          saved: { some: [summary(0)], all: [summary(1)] },
          works: [],
        }),
        "Works.work": async (...id: unknown[]) => ({ works: [await known(...(id as Id))] }),
        "Works.refresh": change(kept.refresh),
        "Works.contents": change(kept.contents),
        "Works.add": change(kept.add),
        "Works.remove": change(kept.remove),
        "Works.read": change(kept.read),
        "Works.unread": change(kept.unread),
        "Works.save": change(save as () => Answer),
        "Works.saveAll": async (...args: unknown[]) => ({
          saving: [kept.saveAll?.(...(args.slice(0, 2) as Id))],
          works: [],
        }),
      },
      "novelty-reader": opened
        ? {
            "Reader.open": async (...args: unknown[]) => {
              const [source, workId, episode, , withWork] = args as [
                ...Id,
                number,
                boolean,
                boolean,
              ];
              const text = (await opened(source, workId, episode)) as object;
              return { ...text, work: withWork ? await known(source, workId) : null };
            },
            "Reader.extent": { width: 100, height: 100, pages: 1 },
          }
        : {},
      "nsh/updater": {
        checkForUpdate: async (options?: { channel: string }) =>
          (await kept.newer?.(options?.channel)) ?? null,
        downloadUpdate: async () => undefined,
        installAndRestart: async () => kept.install?.(),
      },
    },
  });
};

/** The text of the episode being read; its neighbors are beside the screen. */
const TEXT = "id:reading >> label:/本文$/";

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
      return app.press("text:/から読む$/");
    case "readRow": {
      const row = names(app).find((name) => name.startsWith("episode:")) ?? "";
      return app.press(`id:${row.replace(/\d+$/, `${step.episode}`)} >> role:button >> nth=0`);
    }
    case "turn":
      return app.drag(TEXT, { x: -80, y: 0 });
    case "settle":
      return app.wait(700); // The app does it by itself, once the reader has come in.
    case "downloads":
    case "settings":
      await app.press("role:tab[もっと]");
      return app.press(step.do === "downloads" ? "text:保存した作品" : "text:本文の表示");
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
    library: async () => [],
    history: async () => (again ? [read(1, 2, 0), read(0, 3, 1)] : [read(0, 3, 1), read(1, 1, 2)]),
    read: async () => {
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

test("a work added with the library scrolled below keeps its page in front", async () => {
  let added = false;
  const rows = Array.from({ length: 12 }, (_, i) => ({ ...novel(0), workId: `n${i + 10}` }));
  const app = await start(
    {
      library: async () => (added ? [novel(1), ...rows] : rows),
      history: async () => [novel(1)],
      work: async () => ({ ...detail("kakuyomu", "k2"), inLibrary: added }),
      add: async () => {
        added = true;
      },
    },
    800,
  );
  await app.scroll("id:title:library:narou:n12", 150);
  await app.press("role:tab[履歴]");
  await app.press(`id:title:history:${WORKS[1]}`);
  await app.press("ライブラリに追加");
  await app.press("追加済み"); // Rejects when another page is drawn over this one.
});

const tab = (name: string, ...then: string[]) => [`role:tab[${name}]`, ...then];
const WORK = `id:title:library:${WORKS[0]}`;
/** Reads the first work on from the history. */
const readOn = async (app: App) => {
  await app.press("role:tab[履歴]");
  await app.press(`id:title:history:${WORKS[0]}`);
};
const SCREENS: Record<string, string[]> = {
  library: [],
  "library filter": ["絞り込み"],
  "library menu": [`hold:${WORK}`],
  explore: tab("見つける"),
  history: tab("履歴"),
  more: tab("もっと"),
  detail: [WORK],
  "detail menu": [WORK, "hold:role:button[/^第1話/]"],
  reader: [WORK, "text:/から読む$/", TEXT],
  search: ["検索 >> nth=0"],
  downloads: tab("もっと", "text:保存した作品"),
  "reading settings": tab("もっと", "text:本文の表示"),
  "display settings": tab("もっと", "text:外観"),
  storage: tab("もっと", "text:データとストレージ"),
  about: tab("もっと", "text:アプリについて"),
  licenses: tab("もっと", "text:アプリについて", "text:オープンソースライセンス"),
  license: tab("もっと", "text:アプリについて", "text:オープンソースライセンス", "text:Rust"),
  gallery: tab("もっと", "text:コンポーネントギャラリー"),
};

const go = (app: App, step: string) =>
  step.startsWith("hold:") ? app.longPress(step.slice(5)) : app.press(step);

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
/** The face of the main button: ink. */
const FILL = theme.cssVars.light.foreground;
/** `target` of ext/novelty-ui/src/tokens.rs on Android. */
const TARGET = 48;
/**
 * The small button and a segment, whose hitSlop makes up the rest.
 * shortcut: headless layout knows no hitSlop, so any control this high passes; ask for the
 * real target when nsh/test reports it.
 */
const SLOPPED = new Set([36, 42]);
/**
 * Words the screens gave up: one thing has one word (未読, 既読, 保存, バックアップ, 復元, 話, 履歴), and it is
 * the one people use, not that of a developer (取得, 組版) or of a dictionary (版 for バージョン).
 */
const RETIRED =
  /残り|読了|最新まで|ダウンロード|エクスポート|インポート|エピソード|閲覧|失敗しました|取得|組版|いまの|(?<!ベータ|リリース)版/;
/** All that is small and yet stands at the left: whose works are shown, a name to press, and the way back. */
const AT_LEFT = new Set(["すべて", "なろう", "カクヨム", "作者", "戻る"]);

const rolesOf = (node: AccessibilityNode): Set<string> =>
  new Set([
    ...(node.role && !STILL.has(node.role) ? [node.role] : []),
    ...node.children.flatMap((child) => [...rolesOf(child)]),
  ]);

describe("every control has a name and room for a finger, an action is at the right, at most one is the main one, and no word is a retired one", () => {
  for (const [name, path] of Object.entries(SCREENS)) {
    test(name, async () => {
      const app = await start();
      for (const step of path) await go(app, step);
      const wrong: string[] = [];
      const main: string[] = [];
      const root = app.accessibility();
      expect(root !== null).toBe(true);
      for (const role of root ? rolesOf(root) : []) {
        for (let i = 0; i < app.count(`role:${role}`); i += 1) {
          const selector = `role:${role} >> nth=${i}`;
          const label = app.accessibility(selector)?.name;
          const { x, width, height } = app.layout(selector) ?? { x: 0, width: 0, height: 0 };
          if (
            role === "button" &&
            app.viewStyle(selector)?.backgroundColor?.toUpperCase().startsWith(FILL)
          ) {
            main.push(app.texts(selector).join());
          }
          if (!label) wrong.push(`${role} ${i} has no name (${app.texts(selector).join()})`);
          // A slider has its role on the thumb; the track around it takes the finger.
          if (role === "adjustable") continue;
          const small = SLOPPED.has(height);
          if (!small && (width < TARGET || height < TARGET)) {
            wrong.push(`${role} ${label || i} is ${width}×${height}`);
          }
          // On a screen 390 wide. What takes 156 of it or more is a row, or one side of a pair.
          const left = width < 156 && x + width / 2 < 195;
          if (role === "button" && left && name !== "gallery" && !AT_LEFT.has(label ?? "")) {
            wrong.push(`${label} is at the left`);
          }
        }
      }
      expect(wrong).toEqual([]);
      expect(app.texts().filter((text) => RETIRED.test(text))).toEqual([]);
      if (name !== "gallery") expect(main).toEqual(main.slice(0, 1));
    });
  }
});

test("every episode at hand is listed, and one that numbers itself is numbered once", async () => {
  const { episodeTitle } = await import("./src/data/catalog");
  expect([
    episodeTitle(3, "第3話　旅立ち"),
    episodeTitle(3, "第三話"),
    episodeTitle(3, "03話　旅立ち"),
    episodeTitle(3, "旅立ち"),
    episodeTitle(3, "第二章 秘密の話"),
    episodeTitle(3, null),
  ]).toEqual([
    "第3話　旅立ち",
    "第三話",
    "03話　旅立ち",
    "第3話　旅立ち",
    "第3話　第二章 秘密の話",
    "第3話",
  ]);
  const novels = { ...detail("narou", "n1"), novel: { ...novel(0), generalAllNo: 101 } };
  const episodes = Array.from({ length: 101 }, (_, n) => ({ index: n + 1, subtitle: "旅" }));
  const app = await start(
    { work: async () => ({ ...novels, episodes }) },
    9000, // Tall enough to draw them all.
  );
  await app.press(WORK);
  expect(names(app)).toContain("episode:narou:n1:101");
});

test("a work that two pages of a site's list share is shown once", async () => {
  const { uniqueWorks } = await import("./src/data/catalog");
  const works = [novel(0), novel(1), { ...novel(0), title: "改題" }] as Parameters<
    typeof uniqueWorks
  >[0];
  expect(uniqueWorks(works).map((n) => n.title)).toEqual(["改題", "作品2"]);
});

/** Narou's API, giving one work named after what it was asked. */
const API = "https://api.syosetu.com/novelapi/api/*";
const narou = (asked: URLSearchParams[]) => ({
  [API]: ({ url }: { url: string }) => {
    const params = new URLSearchParams(url.slice(url.indexOf("?") + 1));
    asked.push(params);
    const name = params.get("word") ?? `${params.get("order")} ${params.get("genre")}`;
    const work = { ncode: "N1", title: name, writer: "作者" };
    return { body: JSON.stringify([{ allcount: 1 }, work]) };
  },
});

test("a ranking asks the site for its filters, and none stands in for one that failed", async () => {
  const asked: URLSearchParams[] = [];
  const app = await start({}, 1600, narou(asked), {});
  await app.press("role:tab[見つける]");
  await app.press("絞り込み >> nth=0");
  await app.press("label:/^ジャンル、/");
  await app.press("text:推理〔文芸〕");
  await app.wait(400); // The list of genres covers the page until it is gone.
  expect(asked.at(-1)?.get("genre")).toBe("304");
  expect(app.texts()).toContain("dailypoint 304");
  expect(app.texts()).toContain("推理〔文芸〕");
  await app.press("カクヨム >> nth=0"); // Not in the network of this test.
  expect(app.texts()).toContain("再試行");
  expect(app.texts()).not.toContain("dailypoint 304");
});

// shortcut: headless layout knows no animated move, so which way they go is seen on a device only.
test("a tab pushes the one shown aside, and no other passes by", async () => {
  const app = await start({}, 1600, null, undefined, {});
  const seen = () =>
    ["library", "explore", "history", "more"].filter(
      (tab) => app.viewStyle(`id:tab:${tab}`)?.opacity === 1,
    );
  await app.clock?.pause();
  await app.press("role:tab[もっと]");
  await app.clock?.runFor(64);
  expect(seen()).toEqual(["library", "more"]);
  await app.press("role:tab[ライブラリ]"); // Changed their mind halfway.
  expect(seen()).toEqual(["library", "more"]);
  await app.clock?.runFor(1500); // A spring has no end to wait for, but it is long there.
  expect(seen()).toEqual(["library"]);
});

test("a ranking is swiped to, fetched when it comes into view, and left where it was", async () => {
  const asked: string[] = [];
  const works = Array.from({ length: 15 }, (_, i) => ({ ncode: `N${i}`, title: `作${i}` }));
  const app = await start(
    {},
    800,
    {
      [API]: ({ url }: { url: string }) => {
        const order = /order=(\w+)/.exec(url)?.[1];
        if (order) asked.push(order); // A work's page asks for the work alone.
        return { body: JSON.stringify([{ allcount: 15 }, ...works]) };
      },
    },
    {},
  );
  const explored = () => names(app).filter((name) => name.startsWith("title:explore:"));
  await app.press("role:tab[見つける]");
  await app.scroll("id:title:explore:narou:n0", 400);
  const place = app.layout("id:title:explore:narou:n6")?.y;
  await app.drag("id:title:explore:narou:n6", { x: -300, y: 0 });
  expect(asked).toEqual(["dailypoint", "weeklypoint"]);
  // The same works stand in both, and each has its name once.
  expect(explored().length).toBe(new Set(explored()).size);
  expect(app.layout("id:title:explore:narou:n0")?.y).toBeLessThan(200);
  await app.press("role:tab[日間]");
  await app.wait(400);
  expect(app.layout("id:title:explore:narou:n6")?.y).toBe(place);
  await app.press("role:tab[週間]");
  await app.wait(400);
  await app.press("id:title:explore:narou:n0");
  await app.wait(400);
  await app.back();
  await app.wait(400);
  await app.setViewport(600, 800); // The page turned to stays, at its new width.
  expect(app.layout("id:title:explore:narou:n0")?.x).toBeLessThan(600);
  expect(app.layout("id:title:explore:narou:n0")?.x).toBeGreaterThan(0);
  await app.setViewport(390, 800);
  await app.press("role:tab[累計]");
  await app.wait(400);
  expect(asked).toEqual(["dailypoint", "weeklypoint", "hyoka"]); // Not what passed by.
  await app.press("カクヨム >> nth=0");
  expect(app.accessibility("role:tab[日間]")?.selected).toBe(true);
  await app.press("なろう >> nth=0");
  expect(app.accessibility("role:tab[日間]")?.selected).toBe(true);
  await app.press("role:tab[週間]");
  await app.wait(400);
  expect(asked.length).toBe(3); // All of it is at hand.
});

test("the names on the ink of the rankings lie on those of the tabs", async () => {
  const app = await start({}, 800, narou([]), {});
  await app.press("role:tab[見つける]");
  await app.wait(400);
  for (const name of ["日間", "四半期", "累計"]) {
    await app.press(`role:tab[${name}]`); // The ink shows the name it lies on alone.
    await app.wait(1000);
    const [inked, below] = ["id:tabs:ink", `role:tab[${name}]`].map((around) =>
      app.layout(`${around} >> text:${name}`),
    );
    expect(inked).toEqual(below);
  }
});

/** The work of the history, by all that is said of it. */
const READ_WORK = "role:button[作品1。第2話]";

test("deleting is asked for first, and leaving the question deletes nothing", async () => {
  const deleted: unknown[] = [];
  const app = await start({ unread: async (...work) => void deleted.push(work) });
  await app.press("role:tab[履歴]");
  await app.longPress(READ_WORK);
  await app.press("text:履歴から削除");
  await app.press("role:button[キャンセル]");
  await app.wait(400);
  await app.longPress(READ_WORK);
  await app.press("text:履歴から削除");
  await app.back();
  await app.wait(400);
  expect(deleted).toEqual([]);
  await app.longPress(READ_WORK);
  await app.press("text:履歴から削除");
  await app.press("role:button[削除]");
  expect(deleted).toEqual([["narou", "n1"]]);
});

test("a search of the library asks the database alone, even offline", async () => {
  const asked: string[] = [];
  const app = await start(
    {
      searchLibrary: async (word) => {
        asked.push(word);
        return [novel(0)];
      },
    },
    1600,
    null,
    { isOfflineMode: true },
  );
  await app.press("検索 >> nth=0");
  await app.type("検索キーワード >> nth=0", "異世界");
  await app.press("text:検索する");
  expect(asked).toEqual(["異世界"]);
  expect(app.texts()).toContain("「異世界」の検索結果");
  expect(app.texts()).toContain("作品1");
  await app.wait(400); // The sheet covers the page until it is gone.
  await app.press("検索条件を変更");
  expect(app.texts()).toContain("検索する");
  await app.press("閉じる >> nth=0");
  await app.wait(400);
  await app.back();
  expect(app.texts()).not.toContain("「異世界」の検索結果");
  expect(app.count(WORK)).toBe(1);
});

test("a search of a site asks the site, and its results take the list's place", async () => {
  const asked: URLSearchParams[] = [];
  const app = await start({}, 1600, narou(asked), {});
  await app.press("role:tab[見つける]");
  await app.press("検索 >> nth=0");
  await app.type("検索キーワード >> nth=0", "異世界");
  await app.press("text:検索する");
  expect(asked.at(-1)?.get("word")).toBe("異世界");
  expect(app.texts()).toContain("「異世界」の検索結果");
});

test("a work opened from a list shows what the list knows, and has the episode to read at hand", async () => {
  const asked: string[] = [];
  let answered = false;
  let answer = () => {};
  const work = { ...novel(0), lastEpisodeId: null, story: "あらすじの文" };
  const app = await start(
    {
      work: async () => ({
        novel: work,
        episodes: answered ? [{ index: 1, subtitle: "始まり" }] : [],
        inLibrary: false,
      }),
      refresh: () =>
        new Promise((resolve) => {
          answer = () => {
            answered = true;
            resolve(null);
          };
        }),
      open: async (_source, _workId, episode) => {
        asked.push(`open ${episode}`);
        return { episode, empty: false, outdated: false };
      },
    },
    1600,
    null,
    {},
  );
  await app.press(WORK);
  await app.wait(400);
  expect(app.texts()).toContain("あらすじの文"); // The site has not answered yet.
  expect(asked).toEqual([]);
  answer();
  await app.wait(400);
  expect(app.texts()).toContain("第1話　始まり");
  await app.press("text:/から読む$/");
  await app.wait(700);
  expect(app.count(TEXT)).toBe(1);
  expect(asked).toEqual(["open 1", "open 2"]);
});

test("reading goes on past the part of the table of contents that is at hand", async () => {
  const opened: unknown[] = [];
  const read: unknown[] = [];
  const work = { ...novel(0), generalAllNo: 101, lastEpisodeId: 100 };
  const app = await start({
    history: async () => [work],
    // The contents of the last one come with its text.
    work: async () => ({
      novel: work,
      episodes: Array.from({ length: opened.includes(101) ? 101 : 100 }, (_, n) => ({
        index: n + 1,
        subtitle: "旅",
      })),
      inLibrary: true,
    }),
    open: async (_source, _workId, episode) => {
      opened.push(episode);
      return { episode, empty: false, outdated: false };
    },
    read: async (_source, _workId, episode) => void read.push(episode),
  });
  await readOn(app);
  await app.wait(400);
  expect({ opened, read }).toEqual({ opened: [100, 101], read: [100] }); // Ahead of the finger.
  await app.drag(TEXT, { x: -80, y: 0 });
  await app.wait(700);
  expect(read).toEqual([100, 101]);
  await app.drag(TEXT, { x: -80, y: 0 }); // The last there is.
  await app.wait(700);
  expect(app.count("id:reading >> label:第101話　旅。本文")).toBe(1);
  expect(opened).toEqual([100, 101]);
});

/** An episode of the site, set and drawn by the app itself. */
const drawnByTheApp = (lines: number) => ({
  native: { open: null },
  network: {
    "https://ncode.syosetu.com/n1/*": {
      body: `<div class="p-novel__text">${`<p>${"長い話".repeat(30)}</p>`.repeat(lines)}</div>`,
    },
  },
});

for (const vertical of [true, false]) {
  test(`an episode is drawn around the place read, ${vertical ? "columns" : "rows"}`, async () => {
    const { native, network } = drawnByTheApp(100);
    const app = await start(native, 800, network, { isVertical: vertical });
    await readOn(app);
    await app.wait(700);
    const screen = vertical ? 390 : 800;
    const drawn = () => {
      const at = app.layout(TEXT) ?? { x: 0, y: 0, width: 0, height: 0 };
      return vertical ? [at.x, at.x + at.width] : [at.y, at.y + at.height];
    };
    // Columns start at the right, rows at the top.
    expect(drawn()).toEqual(vertical ? [-3 * screen, screen] : [0, 4 * screen]);
    await app.scroll(TEXT, vertical ? -1300 : 2600); // Past what was drawn at first.
    const [from, to] = drawn();
    expect({ size: to - from, before: from <= 0, after: to >= screen }).toEqual({
      size: 4 * screen,
      before: true,
      after: true,
    });
    // Reading on goes back there; the row of the episode starts it over.
    const place = drawn();
    await app.back();
    await app.press("text:/から読む$/");
    await app.wait(700);
    expect(drawn()).toEqual(place);
    await app.back();
    await app.press(`id:episode:${WORKS[0]}:2 >> role:button >> nth=0`);
    await app.wait(700);
    expect(drawn()).toEqual(vertical ? [-3 * screen, screen] : [0, 4 * screen]);
  });
}

test("reading on goes back to the page turned to, and the next episode starts at its first", async () => {
  const { native, network } = drawnByTheApp(40);
  const app = await start(native, 800, network, { isVertical: true, isPageFlip: true });
  const turn = (x: number, y: number) => app.drag("id:reading >> label:/ページ/", { x, y });
  await readOn(app);
  await app.scroll("id:reading >> label:/ページ/", -780); // Pages are turned to the right.
  expect(app.count("label:/第2話。ページ 3 /")).toBe(1);
  await app.back();
  await app.press("text:/から読む$/");
  expect(app.count("label:/第2話。ページ 3 /")).toBe(1);
  await turn(0, -80);
  expect(app.count("id:reading >> label:/第3話。ページ 1 /")).toBe(1);
  await app.wait(700);
  await turn(0, 80);
  await app.wait(700);
  expect(app.count("id:reading >> label:/第2話。ページ 3 /")).toBe(1);
});

test("a finger that rests on the way makes a stack of the episodes, which stays until one is pressed", async () => {
  const work = { ...novel(0), generalAllNo: 9 };
  const loaded: unknown[] = [];
  const read: unknown[] = [];
  const app = await start(
    {
      work: async () => ({ ...detail("narou", "n1"), novel: work }),
      open: async (_source, _workId, episode) => {
        loaded.push(episode);
        return { episode, empty: false, outdated: false };
      },
      read: async (_source, _workId, episode) => void read.push(episode),
    },
    800,
  );
  const stack = async () => {
    await app.dragAndHold(TEXT, { x: -80 });
    await app.wait(1000);
    await app.drop();
    await app.wait(1000);
  };
  const isRead = (episode: number) => {
    // It fills the screen again.
    expect(app.layout("id:reading")).toMatchObject({ x: 0, y: 0, width: 390, height: 800 });
    expect(app.count("role:button[/、読書中$/]")).toBe(0);
    expect(app.count(`id:reading >> label:/^第${episode}話。本文/`)).toBe(1);
  };
  await readOn(app);
  await app.wait(700);
  expect(loaded).toEqual([2, 3]); // The next one is there before the finger is.
  // On the way to the next, nothing lies over the text: only the stack names its episodes.
  await app.dragAndHold(TEXT, { x: -80 });
  expect(app.count("text:/^第3話/")).toBe(0);
  await app.wait(1000);
  expect(app.count("text:/^第3話/")).toBe(1);
  await app.drop();
  await app.back();
  await app.wait(1500);
  await stack();
  expect(app.count("role:button[/、読書中$/]")).toBe(1);
  expect(loaded).toEqual([2, 3, 1, 4]); // All in view or next to it, each once.
  await app.drag("id:reading", { x: -80 }); // Its card is past the edge.
  await app.wait(1500);
  await app.press("role:button[第4話]");
  await app.wait(1500);
  isRead(4);
  await stack();
  await app.back();
  await app.wait(1500);
  isRead(4);
  await stack();
  await app.press("role:button[読んでいた話に戻る]", { position: { x: 195, y: 20 } });
  await app.wait(1500);
  isRead(4);
  expect(read).toEqual([2, 4]); // Not those looked at.
});

test("the place read to is one press away, however much of the contents is at hand", async () => {
  const asked: unknown[] = [];
  let all = 100;
  const app = await start(
    {
      work: async () => ({
        novel: { ...novel(0), generalAllNo: 300 },
        episodes: Array.from({ length: all }, (_, n) => ({ index: n + 1, subtitle: "旅" })),
        missing: all + 1,
        inLibrary: true,
        lastReadEpisode: 150,
      }),
      contents: async (_source, _workId, upTo) => {
        asked.push(upTo);
        all = 200;
      },
    },
    800,
  );
  await app.press(WORK);
  await app.press("続きの話へ");
  await app.wait(1500);
  expect(asked).toEqual([150]);
  const row = app.layout(`id:episode:${WORKS[0]}:150`);
  expect(row !== null && row.y > 0 && row.y < 800).toBe(true);
});

test("one episode is saved by the button of its row, which goes once it is", async () => {
  const saved: unknown[] = [];
  const app = await start(
    {
      work: async () => ({
        ...detail("narou", "n1"),
        episodes: [1, 2, 3].map((index) => ({
          index,
          subtitle: `第${index}話`,
          isDownloaded: saved.includes(index),
        })),
      }),
      save: async (_source, _workId, episode) => {
        saved.push(episode);
        return true;
      },
    },
    1600,
    null,
    {},
  );
  await app.press(WORK);
  await app.press("第3話を保存");
  expect(saved).toEqual([3]);
  expect(app.count("第3話を保存")).toBe(0);
  expect(app.count("第1話を保存")).toBe(1);
});

test("a menu is under the name of what was held", async () => {
  const app = await start();
  const named = (name: string) => app.texts().filter((text) => text === name).length;
  const before = named("作品1");
  await app.longPress(WORK);
  expect(named("作品1")).toBe(before + 1);
});

test("a short story that was read is read again", async () => {
  const short = { ...novel(0), novelType: 2, generalAllNo: 1, lastEpisodeId: 1 };
  const work = { novel: short, episodes: [{ index: 1 }], inLibrary: true };
  const read = await start({ work: async () => ({ ...work, lastReadEpisode: 1 }) });
  await read.press(WORK);
  expect(read.texts()).toContain("もう一度読む");
  const fresh = await start({ work: async () => work });
  await fresh.press(WORK);
  expect(fresh.texts()).toContain("はじめから読む");
});

test("a message stands over the tabs, and where there are none at the bottom", async () => {
  const app = await start({ remove: async () => null });
  await app.longPress(WORK);
  await app.press("role:menuitem[ライブラリから削除]");
  await app.press("role:button[削除]");
  await app.wait(400);
  const message = app.layout("text:ライブラリから削除しました");
  const tabs = app.layout("role:tab[ライブラリ]");
  expect((message?.y ?? 0) + (message?.height ?? 0)).toBeLessThan(tabs?.y ?? 0);
});

test("a setting is kept in the app's storage, not in the database", async () => {
  const app = await start({}, 1600, null, {});
  await app.press("role:tab[もっと]");
  await app.press("text:本文の表示");
  await app.press("role:switch[縦書き]");
  expect(JSON.parse(app.storage().settings)).toMatchObject({ isVertical: true, fontSize: 16 });
});

test("what was done of something that failed is shown, and what was saved behind the reader", async () => {
  let title = "作品1";
  let saved = false;
  const app = await start(
    {
      work: async () => ({
        ...detail("narou", "n1"),
        novel: { ...novel(0), title },
        episodes: [1, 2, 3].map((index) => ({ index, subtitle: "旅", isDownloaded: saved })),
      }),
      refresh: async () => {
        title = "改題";
        return "HTTP 503";
      },
    },
    1600,
    null,
    {},
  );
  await app.press(WORK);
  expect(app.texts()).toContain("改題");
  expect(app.texts().join()).toContain("最新の作品情報を読み込めませんでした");
  await app.press("text:/から読む$/");
  await app.press(TEXT);
  saved = true;
  await app.back();
  expect(app.count("role:button[/、保存済み$/]")).toBe(3);
});

test("a newer version is offered at a start, once, and again when it is asked for", async () => {
  const asked: unknown[] = [];
  let installed = 0;
  const kept: Kept = {
    newer: async (channel) => {
      asked.push(channel);
      return { version: "9.0.0", url: "https://example.com", canInstall: true, shell: false };
    },
    install: async () => {
      installed += 1;
    },
  };
  const app = await start(kept, 1600, null, {});
  expect(app.texts()).toContain("バージョン9.0.0に更新しますか？");
  await app.press("role:button[キャンセル]");
  await app.wait(400);
  const settings = JSON.parse(app.storage().settings) as Partial<Settings>;

  const again = await start(kept, 1600, null, { ...settings, isPreview: true });
  expect(again.texts()).not.toContain("バージョン9.0.0に更新しますか？");
  await again.press("role:tab[もっと]");
  await again.press("text:アプリについて");
  await again.press("text:更新を確認");
  await again.press("role:button[更新]");
  await again.wait(400);
  expect(installed).toBe(1);
  expect(asked).toEqual([undefined, "preview", "preview"]);
});

test("a start tells nothing of a check that failed, and asks nobody while offline", async () => {
  let asked = 0;
  let why = "HTTP 503";
  const kept: Kept = {
    newer: async () => {
      asked += 1;
      throw new Error(why);
    },
  };
  const app = await start(kept, 1600, null, {});
  expect(app.texts()).not.toContain("更新できませんでした");
  await app.press("role:tab[もっと]");
  await app.press("text:アプリについて");
  await app.press("text:更新を確認");
  await app.wait(400);
  expect(app.texts().join()).toContain("HTTP 503");
  await app.press("role:button[OK]");
  await app.wait(400);
  why = "latest.json: HTTP 404"; // The latest release is from before there were manifests.
  await app.press("text:更新を確認");
  await app.wait(400);
  expect(app.texts()).toContain("お使いのバージョンは最新です");
  await start(kept, 1600, null, { isOfflineMode: true });
  expect(asked).toBe(3);
});

test("saving every episode tells how far it is, and of those the site did not give", async () => {
  const total = { current: 2, total: 3, error: "1話を保存できませんでした" };
  const app = await start(
    { saveAll: (source, workId) => ({ source, workId, title: "作品1", ...total }) },
    1600,
    null,
    {},
  );
  await app.press(WORK);
  await app.press("すべて保存");
  await app.wait(400);
  expect(app.texts()).toContain("保存できなかった話があります");
  await app.press("role:button[OK]");
  await app.wait(400);
  expect(app.texts()).toContain("3話中2話");
});

test("the license of each part of the app can be read", async () => {
  const { entries, texts } = licenses;
  expect(entries.filter((entry) => !entry.texts.some((i) => texts[i]))).toEqual([]);
  const app = await start();
  for (const step of SCREENS.license) await app.press(step);
  expect(app.texts().some((text) => text.includes("Permission is hereby granted"))).toBe(true);
});
