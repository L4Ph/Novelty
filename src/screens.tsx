import {
  Canvas,
  colorScheme,
  computed,
  effect,
  Scroll,
  signal,
  Text,
  View,
} from "nsh";
import { Input, NavPage } from "nsh/base";
import { Db, Typesetter } from "novelty-native";
import GenEiKoburi from "../assets/fonts/GenEiKoburiMin6-R.ttf";
import NotoSansJP from "../assets/fonts/NotoSansJP.ttf";
import {
  GENRES,
  RANKING_TYPES,
  fetchNovelInfo,
  fetchRanking,
  fetchToc,
  history,
  library,
  loadEpisodeContent,
  loadSettings,
  novelDetail,
  saveSetting,
  searchNovels,
  stats,
  type EpisodeMeta,
  type Novel,
  type Settings,
  type Source,
} from "./data";
import { DARK, LIGHT, bump, dataVersion, nav, settings, type Palette } from "./state";

function palette(): Palette {
  const mode = settings().themeMode;
  const system = colorScheme();
  const dark = mode === "dark" || (mode === "system" && system === "dark");
  return dark ? DARK : LIGHT;
}

function headerFor(title: string, pal: Palette) {
  return (
    <View
      style={{
        height: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        backgroundColor: pal.bg,
        borderBottomWidth: 1,
        borderBottomColor: pal.border,
      }}
    >
      <If when={nav.routes().length > 1}>
        <Text
          role="button"
          onPress={() => nav.pop()}
          style={{ color: pal.accent, fontSize: 16 }}
        >
          Back
        </Text>
      </If>
      <Text style={{ color: pal.text, fontSize: 18, fontWeight: "600" }}>{title}</Text>
    </View>
  );
}

function Button(props: { label: string; onPress: () => void; pal: Palette; secondary?: boolean }) {
  const { pal } = props;
  return (
    <View
      role="button"
      onPress={props.onPress}
      activeStyle={{ opacity: 0.6 }}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: props.secondary ? pal.surface : pal.accent,
        borderWidth: props.secondary ? 1 : 0,
        borderColor: pal.border,
      }}
    >
      <Text style={{ color: props.secondary ? pal.text : pal.onAccent, fontSize: 14, fontWeight: "600" }}>
        {props.label}
      </Text>
    </View>
  );
}

function sourceLabel(source: Source): string {
  return source === "narou" ? "なろう" : "カクヨム";
}

function novelMeta(n: Novel): string {
  const bits: string[] = [sourceLabel(n.source)];
  if (n.writer) bits.push(n.writer);
  if (n.end === 1) bits.push("連載中");
  else if (n.end === 0) bits.push("完結");
  if (n.generalAllNo) bits.push(`${n.generalAllNo}話`);
  return bits.join(" · ");
}

// ---------------------------------------------------------------- home tabs

function LibraryTab() {
  const p = palette;
  const items = computed(() => {
    dataVersion();
    return library();
  });

  const remove = (n: Novel) => {
    try {
      Db.removeLibrary(n.source, n.workId);
      bump();
    } catch (e) {
      console.log("remove failed", e);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: p().bg }}>
      <If when={items().length === 0} else={<View />}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text style={{ color: p().sub, fontSize: 15 }}>ライブラリは空です。「見つける」から作品を追加してください。</Text>
        </View>
      </If>
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingBottom: 16 }}>
          <Each of={items()} key={(n: Novel) => `${n.source}:${n.workId}`}>
            {(n: () => Novel) => (
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: p().border,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <View
                  style={{ flex: 1 }}
                  onPress={() =>
                    nav.push({ name: "detail", source: n().source, workId: n().workId, title: n().title ?? "" })
                  }
                >
                  <Text style={{ color: p().text, fontSize: 16, fontWeight: "600", numberOfLines: 2 }}>
                    {n().title ?? n().workId}
                  </Text>
                  <Text style={{ color: p().sub, fontSize: 12, marginTop: 4, numberOfLines: 1 }}>
                    {novelMeta(n())}
                  </Text>
                </View>
                <Text
                  role="button"
                  onPress={() => remove(n())}
                  style={{ color: p().sub, fontSize: 13, padding: 6 }}
                >
                  削除
                </Text>
              </View>
            )}
          </Each>
        </View>
      </Scroll>
    </View>
  );
}

function ExploreTab() {
  const p = palette;
  const source = signal<Source>("narou");
  const rankingType = signal("d");
  const word = signal("");
  const items = signal<Novel[]>([]);
  const page = signal(1);
  const hasMore = signal(false);
  const loading = signal(false);
  const error = signal<string | null>(null);

  const load = (reset: boolean) => {
    const src = source();
    const type = rankingType();
    const nextPage = reset ? 1 : page();
    loading.set(true);
    error.set(null);
    fetchRanking(src, type, nextPage)
      .then((res) => {
        items.set(reset ? res.novels : [...items(), ...res.novels]);
        page.set(nextPage + 1);
        hasMore.set(res.hasMore);
      })
      .catch((e) => error.set(String(e)))
      .finally(() => loading.set(false));
  };

  effect(() => {
    source();
    rankingType();
    load(true);
  });

  const switchSource = (s: Source) => {
    source.set(s);
    rankingType.set(RANKING_TYPES[s][0].id);
  };

  const open = (n: Novel) => {
    nav.push({ name: "detail", source: n.source, workId: n.workId, title: n.title ?? "" });
  };

  return (
    <View style={{ flex: 1, backgroundColor: p().bg }}>
      <View style={{ padding: 12, gap: 10 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label="なろう" pal={p()} secondary={source() !== "narou"} onPress={() => switchSource("narou")} />
          <Button label="カクヨム" pal={p()} secondary={source() !== "kakuyomu"} onPress={() => switchSource("kakuyomu")} />
        </View>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Input
            value={word()}
            onChange={({ value }) => word.set(value)}
            placeholder="キーワードで検索"
            style={{
              flex: 1,
              fontSize: 15,
              color: p().text,
              borderWidth: 1,
              borderColor: p().border,
              borderRadius: 8,
              padding: 9,
              backgroundColor: p().surface,
            }}
          />
          <Button
            label="検索"
            pal={p()}
            onPress={() => nav.push({ name: "search", source: source(), word: word() })}
          />
        </View>
        <Scroll horizontal scrollbar={false} style={{ height: 42 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Each of={RANKING_TYPES[source()]} key={(t: { id: string; label: string; path: string }) => t.id}>
              {(t: () => { id: string; label: string; path: string }) => (
                <Text
                  role="button"
                  onPress={() => rankingType.set(t().id)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 16,
                    overflow: "hidden",
                    fontSize: 13,
                    color: rankingType() === t().id ? p().onAccent : p().text,
                    backgroundColor: rankingType() === t().id ? p().accent : p().surface,
                  }}
                >
                  {t().label}
                </Text>
              )}
            </Each>
          </View>
        </Scroll>
      </View>
      <If when={error() !== null}>
        <Text style={{ color: "#cf222e", padding: 12, fontSize: 13 }}>{error() ?? ""}</Text>
      </If>
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingBottom: 16 }}>
          <Each of={items()} key={(n: Novel, i: number) => `${n.source}:${n.workId}:${i}`}>
            {(n: () => Novel) => (
              <View
                onPress={() => open(n())}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: p().border,
                }}
              >
                <Text style={{ color: p().text, fontSize: 16, fontWeight: "600", numberOfLines: 2 }}>
                  {n().title ?? n().workId}
                </Text>
                <Text style={{ color: p().sub, fontSize: 12, marginTop: 4, numberOfLines: 1 }}>
                  {novelMeta(n())}
                </Text>
              </View>
            )}
          </Each>
          <If when={loading()}>
            <Text style={{ color: p().sub, textAlign: "center", padding: 12 }}>読み込み中...</Text>
          </If>
          <If when={!loading() && hasMore()}>
            <View style={{ alignItems: "center", padding: 12 }}>
              <Button label="もっと見る" pal={p()} secondary onPress={() => load(false)} />
            </View>
          </If>
        </View>
      </Scroll>
    </View>
  );
}

function HistoryTab() {
  const p = palette;
  const items = computed(() => {
    dataVersion();
    return history();
  });

  const remove = (n: Novel) => {
    Db.deleteHistory(n.source, n.workId);
    bump();
  };

  return (
    <View style={{ flex: 1, backgroundColor: p().bg }}>
      <If when={items().length === 0} else={<View />}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text style={{ color: p().sub, fontSize: 15 }}>履歴がありません。</Text>
        </View>
      </If>
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingBottom: 16 }}>
          <Each of={items()} key={(n: Novel) => `${n.source}:${n.workId}`}>
            {(n: () => Novel) => (
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: p().border,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <View
                  style={{ flex: 1 }}
                  onPress={() =>
                    nav.push({
                      name: "reader",
                      source: n().source,
                      workId: n().workId,
                      episode: n().lastEpisodeId ?? 1,
                    })
                  }
                >
                  <Text style={{ color: p().text, fontSize: 16, fontWeight: "600", numberOfLines: 2 }}>
                    {n().title ?? n().workId}
                  </Text>
                  <Text style={{ color: p().sub, fontSize: 12, marginTop: 4, numberOfLines: 1 }}>
                    {novelMeta(n())} · 第{n().lastEpisodeId ?? 1}話
                  </Text>
                </View>
                <Text
                  role="button"
                  onPress={() => remove(n())}
                  style={{ color: p().sub, fontSize: 13, padding: 6 }}
                >
                  削除
                </Text>
              </View>
            )}
          </Each>
        </View>
      </Scroll>
    </View>
  );
}

function ToggleRow(props: {
  title: string;
  subtitle?: string;
  value: boolean;
  onToggle: () => void;
  pal: Palette;
}) {
  const { pal } = props;
  return (
    <View
      role="button"
      onPress={props.onToggle}
      activeStyle={{ opacity: 0.6 }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: pal.border,
        gap: 12,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: pal.text, fontSize: 15 }}>{props.title}</Text>
        <If when={props.subtitle !== undefined}>
          <Text style={{ color: pal.sub, fontSize: 12, marginTop: 2 }}>{props.subtitle ?? ""}</Text>
        </If>
      </View>
      <Text style={{ color: props.value ? pal.accent : pal.sub, fontSize: 14, fontWeight: "600" }}>
        {props.value ? "ON" : "OFF"}
      </Text>
    </View>
  );
}

function LinkRow(props: { title: string; onPress: () => void; pal: Palette }) {
  const { pal } = props;
  return (
    <View
      role="button"
      onPress={props.onPress}
      activeStyle={{ opacity: 0.6 }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: pal.border,
      }}
    >
      <Text style={{ color: pal.text, fontSize: 15, flex: 1 }}>{props.title}</Text>
      <Text style={{ color: pal.sub, fontSize: 15 }}>›</Text>
    </View>
  );
}

function MoreTab() {
  const p = palette;
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    settings.set({ ...settings(), [key]: value });
    saveSetting(key, value);
  };

  return (
    <Scroll style={{ flex: 1, backgroundColor: p().bg }}>
      <View style={{ paddingBottom: 24 }}>
        <ToggleRow
          pal={p()}
          title="オフラインモード"
          subtitle="通信を行わず、保存済みのコンテンツのみ利用します"
          value={settings().isOfflineMode}
          onToggle={() => update("isOfflineMode", !settings().isOfflineMode)}
        />
        <ToggleRow
          pal={p()}
          title="シークレットモード"
          subtitle="閲覧履歴の記録を一時停止します"
          value={settings().isIncognito}
          onToggle={() => update("isIncognito", !settings().isIncognito)}
        />
        <LinkRow pal={p()} title="ダウンロード" onPress={() => nav.push({ name: "downloads" })} />
        <LinkRow pal={p()} title="表示設定" onPress={() => nav.push({ name: "appearance-settings" })} />
        <LinkRow pal={p()} title="閲覧設定" onPress={() => nav.push({ name: "reader-settings" })} />
        <LinkRow pal={p()} title="データとストレージ" onPress={() => nav.push({ name: "storage" })} />
        <LinkRow pal={p()} title="アプリについて" onPress={() => nav.push({ name: "about" })} />
      </View>
    </Scroll>
  );
}

export function HomePage() {
  const p = palette;
  const tab = signal<"library" | "explore" | "history" | "more">("library");
  const tabs: { id: "library" | "explore" | "history" | "more"; label: string }[] = [
    { id: "library", label: "ライブラリ" },
    { id: "explore", label: "見つける" },
    { id: "history", label: "履歴" },
    { id: "more", label: "もっと" },
  ];
  const title = () => {
    switch (tab()) {
      case "library":
        return "ライブラリ";
      case "explore":
        return "見つける";
      case "history":
        return "履歴";
      case "more":
        return "もっと";
    }
  };
  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title={title()} header={headerFor(title(), p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <View style={{ flex: 1 }}>
        <If when={tab() === "library"} else={<View />}>
          <LibraryTab />
        </If>
        <If when={tab() === "explore"} else={<View />}>
          <ExploreTab />
        </If>
        <If when={tab() === "history"} else={<View />}>
          <HistoryTab />
        </If>
        <If when={tab() === "more"} else={<View />}>
          <MoreTab />
        </If>
      </View>
      <View
        style={{
          flexDirection: "row",
          borderTopWidth: 1,
          borderTopColor: p().border,
          backgroundColor: p().bg,
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <Each of={tabs} key={(t: { id: "library" | "explore" | "history" | "more"; label: string }) => t.id}>
          {(t: () => { id: "library" | "explore" | "history" | "more"; label: string }) => (
            <View
              role="button"
              onPress={() => tab.set(t().id)}
              activeStyle={{ opacity: 0.6 }}
              style={{ flex: 1, alignItems: "center", paddingVertical: 12 }}
            >
              <Text
                style={{
                  color: tab() === t().id ? p().accent : p().sub,
                  fontSize: 13,
                  fontWeight: tab() === t().id ? "700" : "500",
                }}
              >
                {t().label}
              </Text>
            </View>
          )}
        </Each>
      </View>
    </NavPage>
  );
}

// ---------------------------------------------------------------- detail

export function DetailPage(props: { source: Source; workId: string }) {
  const p = palette;
  const detail = signal<{ novel: Novel | null; episodes: EpisodeMeta[]; inLibrary: boolean }>({
    novel: null,
    episodes: [],
    inLibrary: false,
  });
  const loading = signal(false);
  const error = signal<string | null>(null);
  const progress = signal("");

  const reload = () => {
    const d = novelDetail(props.source, props.workId);
    detail.set(d);
  };

  const refresh = () => {
    const s = settings();
    if (s.isOfflineMode) {
      reload();
      return;
    }
    loading.set(true);
    error.set(null);
    (async () => {
      try {
        const info = await fetchNovelInfo(props.source, props.workId);
        Db.upsertNovel(JSON.stringify(info));
        const toc = await fetchToc(props.source, props.workId, info);
        Db.setToc(props.source, props.workId, JSON.stringify(toc));
        reload();
        bump();
      } catch (e) {
        error.set(String(e));
        reload();
      } finally {
        loading.set(false);
      }
    })();
  };

  effect(() => {
    reload();
    refresh();
  });

  const toggleLibrary = () => {
    if (detail().inLibrary) {
      Db.removeLibrary(props.source, props.workId);
    } else {
      Db.addLibrary(props.source, props.workId);
    }
    reload();
    bump();
  };

  const downloadAll = () => {
    const list = detail().episodes;
    if (!list.length) return;
    (async () => {
      let done = 0;
      for (const ep of list) {
        progress.set(`${done + 1}/${list.length}`);
        try {
          await loadEpisodeContent(props.source, props.workId, ep, detail().novel, settings());
        } catch (e) {
          console.log("download failed", ep.index, e);
        }
        done += 1;
      }
      progress.set(`完了 (${done}/${list.length})`);
      reload();
      bump();
    })();
  };

  const removeDownloads = () => {
    Db.deleteDownloaded(props.source, props.workId);
    progress.set("");
    reload();
  };

  const title = () => detail().novel?.title ?? props.workId;

  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title={title()} header={headerFor(title(), p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <Scroll style={{ flex: 1 }}>
        <View style={{ padding: 16, gap: 12, paddingBottom: 32 }}>
          <If when={detail().novel !== null} else={<Text style={{ color: p().sub }}>読み込み中...</Text>}>
            {() => (
              <View style={{ gap: 10 }}>
                <Text style={{ color: p().text, fontSize: 20, fontWeight: "700" }}>{detail().novel?.title ?? props.workId}</Text>
                <Text style={{ color: p().sub, fontSize: 13 }}>{novelMeta(detail().novel as Novel)}</Text>
                <If when={detail().novel?.keyword !== null && detail().novel?.keyword !== undefined}>
                  <Text style={{ color: p().sub, fontSize: 12 }}>{detail().novel?.keyword ?? ""}</Text>
                </If>
                <If when={detail().novel?.story !== null && detail().novel?.story !== undefined}>
                  <Text style={{ color: p().text, fontSize: 14, lineHeight: 22 }}>{detail().novel?.story ?? ""}</Text>
                </If>
              </View>
            )}
          </If>
          <If when={loading()}>
            <Text style={{ color: p().sub, fontSize: 13 }}>更新中...</Text>
          </If>
          <If when={error() !== null}>
            <Text style={{ color: "#cf222e", fontSize: 12 }}>更新に失敗しました: {error() ?? ""}</Text>
          </If>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Button
              pal={p()}
              label={detail().inLibrary ? "ライブラリ登録済み" : "ライブラリに追加"}
              onPress={toggleLibrary}
            />
            <Button pal={p()} secondary label="すべてダウンロード" onPress={downloadAll} />
            <Button pal={p()} secondary label="ダウンロード削除" onPress={removeDownloads} />
          </View>
          <If when={progress() !== ""}>
            <Text style={{ color: p().sub, fontSize: 13 }}>{progress()}</Text>
          </If>
          <Text style={{ color: p().text, fontSize: 15, fontWeight: "700", marginTop: 8 }}>
            目次 ({detail().episodes.length})
          </Text>
          <Each of={detail().episodes} key={(e: EpisodeMeta) => `${e.index}`}>
            {(e: () => EpisodeMeta) => (
              <View
                role="button"
                onPress={() =>
                  nav.push({
                    name: "reader",
                    source: props.source,
                    workId: props.workId,
                    episode: e().index,
                  })
                }
                activeStyle={{ opacity: 0.6 }}
                style={{
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: p().border,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Text style={{ color: p().sub, fontSize: 12, width: 44 }}>第{e().index}話</Text>
                <Text style={{ color: p().text, fontSize: 14, flex: 1, numberOfLines: 1 }}>
                  {e().subtitle ?? ""}
                </Text>
                <If when={e().isDownloaded === true}>
                  <Text style={{ color: p().accent, fontSize: 11 }}>保存済</Text>
                </If>
              </View>
            )}
          </Each>
        </View>
      </Scroll>
    </NavPage>
  );
}

// ---------------------------------------------------------------- reader

type Glyph = { ch: string; kind: "base" | "ruby"; x: number; y: number; size: number };
type PageLayout = { width: number; height: number; pages: Glyph[][] };

export function ReaderPage(props: { source: Source; workId: string; episode: number }) {
  const p = palette;
  const episode = signal(props.episode);
  const markup = signal("");
  const subtitle = signal("");
  const page = signal(0);
  const error = signal<string | null>(null);
  const widthSig = signal(0);
  const heightSig = signal(0);
  const novelSig = signal<Novel | null>(null);
  const episodesSig = signal<EpisodeMeta[]>([]);
  const touchStartX = { value: 0 };

  const layout = computed(() => {
    const s = settings();
    const m = markup();
    const w = widthSig();
    const h = heightSig();
    if (!m || w <= 0 || h <= 0) {
      return { width: w, height: h, pages: [] as Glyph[][] } as PageLayout;
    }
    return JSON.parse(
      Typesetter.layout(m, s.fontSize, s.lineHeight, w, h, s.isVertical, s.isRubyEnabled),
    ) as PageLayout;
  });
  const totalPages = computed(() => Math.max(1, layout().pages.length));

  effect(() => {
    const src = props.source;
    const wid = props.workId;
    const ep = episode();
    const s = settings();
    const d = novelDetail(src, wid);
    novelSig.set(d.novel);
    episodesSig.set(d.episodes);
    const meta = d.episodes.find((e) => e.index === ep) ?? { index: ep };
    subtitle.set(meta.subtitle ?? "");
    page.set(0);
    error.set(null);
    markup.set("");
    loadEpisodeContent(src, wid, meta, d.novel, s)
      .then((m) => {
        markup.set(m);
        if (!s.isIncognito) {
          try {
            Db.addHistory(src, wid, ep);
            bump();
          } catch (e) {
            console.log("history failed", e);
          }
        }
      })
      .catch((e) => error.set(String(e)));
  });

  const title = () => {
    const n = novelSig();
    if (n?.novelType === 2) return n.title ?? props.workId;
    const sub = subtitle();
    return sub ? `第${episode()}話 ${sub}` : `第${episode()}話`;
  };

  const moveEpisode = (delta: number) => {
    const list = episodesSig();
    const idx = list.findIndex((e) => e.index === episode());
    if (idx < 0) return;
    const next = list[idx + delta];
    if (next) episode.set(next.index);
  };

  const turn = (delta: number) => {
    const next = page() + delta;
    if (next < 0) {
      moveEpisode(-1);
      return;
    }
    if (next >= totalPages()) {
      moveEpisode(1);
      return;
    }
    page.set(next);
  };

  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title={title()} header={headerFor(title(), p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <View style={{ flex: 1, backgroundColor: p().bg }}>
        <If when={error() !== null}>
          <View style={{ padding: 16 }}>
            <Text style={{ color: "#cf222e", fontSize: 14 }}>エラー: {error() ?? ""}</Text>
          </View>
        </If>
        <If when={markup() === "" && error() === null}>
          <View style={{ padding: 16 }}>
            <Text style={{ color: p().sub, fontSize: 14 }}>読み込み中...</Text>
          </View>
        </If>
        <Canvas
          style={{ flex: 1 }}
          onLayout={(e) => {
            widthSig.set(e.bounds.size.width);
            heightSig.set(e.bounds.size.height);
          }}
          onTouchStart={(e) => {
            touchStartX.value = e.locationX;
          }}
          onTouchEnd={(e) => {
            const dx = e.locationX - touchStartX.value;
            if (Math.abs(dx) > 40) {
              turn(dx < 0 ? 1 : -1);
            } else {
              turn(e.locationX < widthSig() / 2 ? 1 : -1);
            }
          }}
          draw={(cx, { width, height }) => {
            const pal = p();
            cx.fillStyle = pal.bg;
            cx.fillRect(0, 0, width, height);
            const lay = layout();
            const total = Math.max(1, lay.pages.length);
            const idx = Math.min(page(), total - 1);
            const glyphs = lay.pages[idx] ?? [];
            cx.fillStyle = pal.text;
            cx.textAlign = "center";
            cx.textBaseline = "top";
            for (const g of glyphs) {
              cx.font = `${g.size}px ${GenEiKoburi}`;
              cx.fillText(g.ch, g.x, g.y);
            }
          }}
        />
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
            paddingVertical: 8,
            borderTopWidth: 1,
            borderTopColor: p().border,
          }}
        >
          <Text role="button" onPress={() => moveEpisode(-1)} style={{ color: p().accent, fontSize: 13 }}>
            前の話
          </Text>
          <Text style={{ color: p().sub, fontSize: 12 }}>
            {page() + 1} / {totalPages()}
          </Text>
          <Text role="button" onPress={() => moveEpisode(1)} style={{ color: p().accent, fontSize: 13 }}>
            次の話
          </Text>
        </View>
      </View>
    </NavPage>
  );
}

// ---------------------------------------------------------------- search

export function SearchPage(props: { source: Source; word?: string }) {
  const p = palette;
  const word = signal(props.word ?? "");
  const items = signal<Novel[]>([]);
  const allCount = signal(0);
  const page = signal(1);
  const loading = signal(false);
  const searched = signal(false);
  const error = signal<string | null>(null);

  const run = (reset: boolean) => {
    const w = word().trim();
    if (!w) return;
    const nextPage = reset ? 1 : page();
    loading.set(true);
    error.set(null);
    searchNovels(props.source, w, nextPage)
      .then((res) => {
        items.set(reset ? res.novels : [...items(), ...res.novels]);
        allCount.set(res.allCount);
        page.set(nextPage + 1);
        searched.set(true);
      })
      .catch((e) => error.set(String(e)))
      .finally(() => loading.set(false));
  };

  effect(() => {
    if (props.word) run(true);
  });

  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title="検索" header={headerFor("検索", p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <View style={{ flex: 1, backgroundColor: p().bg }}>
        <View style={{ padding: 12, flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Input
            value={word()}
            onChange={({ value }) => word.set(value)}
            placeholder={`${sourceLabel(props.source)}を検索`}
            style={{
              flex: 1,
              fontSize: 15,
              color: p().text,
              borderWidth: 1,
              borderColor: p().border,
              borderRadius: 8,
              padding: 9,
              backgroundColor: p().surface,
            }}
          />
          <Button label="検索" pal={p()} onPress={() => run(true)} />
        </View>
        <If when={loading()}>
          <Text style={{ color: p().sub, padding: 12 }}>検索中...</Text>
        </If>
        <If when={error() !== null}>
          <Text style={{ color: "#cf222e", padding: 12, fontSize: 13 }}>{error() ?? ""}</Text>
        </If>
        <If when={searched() && items().length === 0 && !loading()}>
          <Text style={{ color: p().sub, padding: 12 }}>見つかりませんでした</Text>
        </If>
        <Scroll style={{ flex: 1 }}>
          <View style={{ paddingBottom: 16 }}>
            <Each of={items()} key={(n: Novel, i: number) => `${n.source}:${n.workId}:${i}`}>
              {(n: () => Novel) => (
                <View
                  onPress={() =>
                    nav.push({ name: "detail", source: n().source, workId: n().workId, title: n().title ?? "" })
                  }
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: p().border,
                  }}
                >
                  <Text style={{ color: p().text, fontSize: 16, fontWeight: "600", numberOfLines: 2 }}>
                    {n().title ?? n().workId}
                  </Text>
                  <Text style={{ color: p().sub, fontSize: 12, marginTop: 4, numberOfLines: 1 }}>
                    {novelMeta(n())}
                  </Text>
                </View>
              )}
            </Each>
            <If when={items().length > 0 && items().length < allCount()}>
              <View style={{ alignItems: "center", padding: 12 }}>
                <Button label="もっと見る" pal={p()} secondary onPress={() => run(false)} />
              </View>
            </If>
          </View>
        </Scroll>
      </View>
    </NavPage>
  );
}

// ---------------------------------------------------------------- settings

export function ReaderSettingsPage() {
  const p = palette;
  const s = () => settings();
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    settings.set({ ...settings(), [key]: value });
    saveSetting(key, value);
  };
  const adjustFont = (delta: number) => {
    const next = Math.min(30, Math.max(10, Math.round((s().fontSize + delta) * 2) / 2));
    update("fontSize", next);
  };
  const adjustLine = (delta: number) => {
    const min = s().isRubyEnabled ? 1.3 : 1.0;
    const next = Math.min(3, Math.max(min, Math.round((s().lineHeight + delta) * 10) / 10));
    update("lineHeight", next);
  };
  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title="閲覧設定" header={headerFor("閲覧設定", p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <Scroll style={{ flex: 1, backgroundColor: p().bg }}>
        <View style={{ padding: 16, gap: 14 }}>
          <Text style={{ color: p().accent, fontSize: 13, fontWeight: "700" }}>フォント</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text style={{ color: p().text, fontSize: 15, flex: 1 }}>
              サイズ: {s().fontSize.toFixed(1)}
            </Text>
            <Button label="−" pal={p()} secondary onPress={() => adjustFont(-1)} />
            <Button label="＋" pal={p()} secondary onPress={() => adjustFont(1)} />
          </View>
          <Text style={{ color: p().accent, fontSize: 13, fontWeight: "700", marginTop: 8 }}>レイアウト</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text style={{ color: p().text, fontSize: 15, flex: 1 }}>
              行間: {s().lineHeight.toFixed(1)}
            </Text>
            <Button label="−" pal={p()} secondary onPress={() => adjustLine(-0.1)} />
            <Button label="＋" pal={p()} secondary onPress={() => adjustLine(0.1)} />
          </View>
          <If when={s().isRubyEnabled && s().lineHeight < 1.3}>
            <Text style={{ color: "#cf222e", fontSize: 12 }}>ルビが重なる可能性があります</Text>
          </If>
          <ToggleRow
            pal={p()}
            title="縦書き"
            value={s().isVertical}
            onToggle={() => update("isVertical", !s().isVertical)}
          />
          <If when={s().isVertical}>
            <ToggleRow
              pal={p()}
              title="ページ送り"
              value={s().isPageFlip}
              onToggle={() => update("isPageFlip", !s().isPageFlip)}
            />
          </If>
          <ToggleRow
            pal={p()}
            title="ルビを表示"
            subtitle="オフにすると行間をより小さく設定できます"
            value={s().isRubyEnabled}
            onToggle={() => update("isRubyEnabled", !s().isRubyEnabled)}
          />
        </View>
      </Scroll>
    </NavPage>
  );
}

export function AppearanceSettingsPage() {
  const p = palette;
  const modes: { id: Settings["themeMode"]; label: string }[] = [
    { id: "system", label: "システム設定に従う" },
    { id: "light", label: "ライト" },
    { id: "dark", label: "ダーク" },
  ];
  const select = (mode: Settings["themeMode"]) => {
    settings.set({ ...settings(), themeMode: mode });
    saveSetting("themeMode", mode);
  };
  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title="表示設定" header={headerFor("表示設定", p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <View style={{ flex: 1, backgroundColor: p().bg, paddingTop: 8 }}>
        <Text style={{ color: p().accent }}>{""}</Text>
        <Text style={{ color: p().accent, fontSize: 13, fontWeight: "700", paddingHorizontal: 16, paddingVertical: 8 }}>
          テーマ
        </Text>
        <Each of={modes} key={(m: { id: Settings["themeMode"]; label: string }) => m.id}>
          {(m: () => { id: Settings["themeMode"]; label: string }) => (
            <View
              role="button"
              onPress={() => select(m().id)}
              activeStyle={{ opacity: 0.6 }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: 16,
                paddingVertical: 14,
                borderBottomWidth: 1,
                borderBottomColor: p().border,
                gap: 12,
              }}
            >
              <Text style={{ color: p().accent, fontSize: 16, width: 20 }}>
                {settings().themeMode === m().id ? "●" : "○"}
              </Text>
              <Text style={{ color: p().text, fontSize: 15 }}>{m().label}</Text>
            </View>
          )}
        </Each>
      </View>
    </NavPage>
  );
}

export function StoragePage() {
  const p = palette;
  const info = computed(() => {
    dataVersion();
    return stats();
  });
  const clearDownloads = () => {
    const lib = library();
    for (const n of lib) {
      Db.deleteDownloaded(n.source, n.workId);
    }
    bump();
  };
  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title="データとストレージ" header={headerFor("データとストレージ", p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <Scroll style={{ flex: 1, backgroundColor: p().bg }}>
        <View style={{ padding: 16, gap: 12 }}>
          <Text style={{ color: p().text, fontSize: 15 }}>作品: {info().novels}</Text>
          <Text style={{ color: p().text, fontSize: 15 }}>ライブラリ: {info().library}</Text>
          <Text style={{ color: p().text, fontSize: 15 }}>履歴: {info().history}</Text>
          <Text style={{ color: p().text, fontSize: 15 }}>保存済み本文: {info().contents}話</Text>
          <Text style={{ color: p().sub, fontSize: 13 }}>
            本文サイズ: {(info().contentBytes / 1024).toFixed(1)} KB
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <Button pal={p()} secondary label="ダウンロード済み本文を削除" onPress={clearDownloads} />
          </View>
        </View>
      </Scroll>
    </NavPage>
  );
}

export function DownloadsPage() {
  const p = palette;
  const items = computed(() => {
    dataVersion();
    const out: { novel: Novel; downloaded: number }[] = [];
    for (const n of library()) {
      const d = novelDetail(n.source, n.workId);
      const count = d.episodes.filter((e) => e.isDownloaded).length;
      if (count > 0) out.push({ novel: n, downloaded: count });
    }
    return out;
  });
  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title="ダウンロード" header={headerFor("ダウンロード", p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <Scroll style={{ flex: 1, backgroundColor: p().bg }}>
        <If when={items().length === 0} else={<View />}>
          <Text style={{ color: p().sub, padding: 16 }}>完了したダウンロードはありません</Text>
        </If>
        <View>
          <Each of={items()} key={(it: { novel: Novel; downloaded: number }) => `${it.novel.source}:${it.novel.workId}`}>
            {(it: () => { novel: Novel; downloaded: number }) => (
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: p().border,
                }}
              >
                <Text style={{ color: p().text, fontSize: 15, fontWeight: "600" }}>
                  {it().novel.title ?? it().novel.workId}
                </Text>
                <Text style={{ color: p().sub, fontSize: 12, marginTop: 4 }}>
                  {sourceLabel(it().novel.source)} · {it().downloaded}話 保存済み
                </Text>
              </View>
            )}
          </Each>
        </View>
      </Scroll>
    </NavPage>
  );
}

export function AboutPage() {
  const p = palette;
  return (
    <NavPage headerStyle={{ backgroundColor: p().bg, color: p().text, tintColor: p().accent }} statusBar={{ foreground: p().isDark ? "light" : "dark" }} title="アプリについて" header={headerFor("アプリについて", p())} style={{ flex: 1, backgroundColor: p().bg }}>
      <Scroll style={{ flex: 1, backgroundColor: p().bg }}>
        <View style={{ padding: 16, gap: 10 }}>
          <Text style={{ color: p().text, fontSize: 20, fontWeight: "700" }}>Novelty</Text>
          <Text style={{ color: p().sub, fontSize: 13 }}>バージョン 1.18.1</Text>
          <Text style={{ color: p().text, fontSize: 14, lineHeight: 22 }}>
            「小説家になろう」「カクヨム」を読むための非公式クライアントアプリです。
          </Text>
          <Text style={{ color: p().sub, fontSize: 12, lineHeight: 20 }}>
            本アプリは、あなたの個人情報を収集しません。
          </Text>
        </View>
      </Scroll>
    </NavPage>
  );
}

export function loadInitialSettings(): void {
  settings.set(loadSettings());
}
