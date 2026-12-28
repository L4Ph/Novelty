import { announce, computed, List, safeAreaInsets, Scroll, signal, Text, View } from "nsh";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { Button } from "../ui/Button";
import { CheckRow } from "../ui/CheckRow";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { Loading } from "../ui/Loading";
import { Segmented } from "../ui/Segmented";
import { SelectField } from "../ui/SelectField";
import { color, finish, flex1, row, screen, space, type } from "../ui/theme";
import { libraryRevision, settings, type Route } from "../store";

type SearchQuery = Extract<Route, { name: "search" }>["query"];

export function SearchPage(props: { query: SearchQuery }) {
  const insets = safeAreaInsets();
  const source = signal<data.Source>(props.query.source ?? "narou");
  const word = signal(props.query.word ?? "");
  const notword = signal(props.query.notword ?? "");
  const title = signal(props.query.title ?? false);
  const ex = signal(props.query.ex ?? false);
  const keyword = signal(props.query.keyword ?? false);
  const wname = signal(props.query.wname ?? false);
  const genreId = signal(props.query.genreId ?? "");
  const novelType = signal(props.query.type ?? "");
  const order = signal(props.query.order ?? "new");
  const serialStatus = signal(props.query.serialStatus ?? "");
  const charRange = signal(props.query.totalCharacterCountRange ?? "");
  const showForm = signal(true);
  const items = signal<data.Novel[]>([]);
  const works = computed(() => data.uniqueWorks(items()));
  const allCount = signal(0);
  const page = signal(1);
  const loading = signal(false);
  const error = signal<data.AppError | null>(null);
  const searched = signal(false);
  let generation = 0;

  const libKeys = computed(async () => {
    libraryRevision();
    const all = await data.library();
    return new Set(all.map((n) => `${n.source}:${n.workId}`));
  });

  const run = (reset: boolean) => {
    if (settings().isOfflineMode) {
      error.set({
        title: "オフラインモード中は検索できません",
        message: "オフラインモードを解除してから検索してください。",
      });
      searched.set(true);
      return;
    }
    if (reset) {
      showForm.set(false);
      items.set([]);
      allCount.set(0);
      searched.set(false);
      page.set(1);
    }
    const nextPage = reset ? 1 : page();
    const query: data.SearchInput = {
      source: source(),
      word: word(),
      notword: notword(),
      title: title(),
      ex: ex(),
      keyword: keyword(),
      wname: wname(),
      genreId: genreId() === "" ? null : genreId(),
      type: novelType() === "" ? null : novelType(),
      order: order(),
      serialStatus: serialStatus() === "" ? null : serialStatus(),
      totalCharacterCountRange: charRange() === "" ? null : charRange(),
    };
    const current = generation + 1;
    generation = current;
    loading.set(true);
    error.set(null);
    data
      .searchNovels(query, nextPage)
      .then((res) => {
        if (generation !== current) return;
        items.set(reset ? res.novels : [...items(), ...res.novels]);
        allCount.set(res.allCount);
        page.set(nextPage + 1);
        searched.set(true);
        if (reset) announce(`${res.allCount}件の作品が見つかりました`);
      })
      .catch((e) => {
        if (generation !== current) return;
        error.set(data.toAppError(e, "検索に失敗しました"));
        searched.set(true);
      })
      .finally(() => {
        if (generation === current) loading.set(false);
      });
  };

  const switchSource = (next: string) => {
    const src = next as data.Source;
    if (src === source()) return;
    source.set(src);
    if (src === "narou") {
      serialStatus.set("");
      charRange.set("");
    } else {
      title.set(false);
      ex.set(false);
      keyword.set(false);
      wname.set(false);
      genreId.set("");
      novelType.set("");
      order.set("new");
    }
  };

  const genreItems = () => [
    { value: "", title: "指定なし" },
    ...data.GENRES[source()].map((g) => ({ value: g.id, title: g.name })),
  ];

  const typeItems = () => [
    { value: "", title: "すべて" },
    ...Object.entries(data.NOVEL_TYPES).map(([value, label]) => ({ value, title: label })),
  ];

  const orderItems = () =>
    Object.entries(data.NOVEL_ORDERS).map(([value, label]) => ({ value, title: label }));

  const serialItems = [
    { value: "", title: "指定なし" },
    { value: "running", title: "連載中" },
    { value: "completed", title: "完結" },
  ];

  const charItems = [
    { value: "", title: "指定なし" },
    { value: "-20000", title: "〜2万字" },
    { value: "20000-100000", title: "2万〜10万字" },
    { value: "100000-", title: "10万字〜" },
    { value: "500000-", title: "50万字〜" },
  ];

  return (
    <AppPage
      title={showForm() || !word() ? "検索" : `「${word()}」の検索結果`}
      // Back from the results is to what was asked for.
      popOnBack={showForm()}
      onBackPress={() => showForm.set(true)}
    >
      <View style={screen()}>
        <If when={showForm()}>
          <Scroll style={flex1}>
            <View
              style={{
                gap: space.lg,
                padding: space.lg,
                paddingBottom: "calc(env(safe-area-inset-bottom) + 120px)",
              }}
            >
              <Segmented
                label="検索サイト"
                value={source()}
                onChange={switchSource}
                options={[
                  { value: "narou", label: "なろう" },
                  { value: "kakuyomu", label: "カクヨム" },
                ]}
              />
              <View style={{ ...finish.card(), gap: space.lg, padding: space.lg }}>
                <Field
                  label="検索キーワード"
                  value={word()}
                  onChange={(value) => word.set(value)}
                  placeholder="タイトル、作者名など"
                  returnKeyType="search"
                  onSubmit={() => run(true)}
                />
                {source() === "narou" ? (
                  <View style={{ gap: space.xs }}>
                    <Text style={{ ...type.footnote, fontWeight: 600, color: color.fg() }}>
                      検索対象
                    </Text>
                    <View style={{ ...row, flexWrap: "wrap", columnGap: space.lg }}>
                      <CheckRow label="タイトル" checked={title()} onChange={(v) => title.set(v)} />
                      <CheckRow label="あらすじ" checked={ex()} onChange={(v) => ex.set(v)} />
                      <CheckRow
                        label="キーワード"
                        checked={keyword()}
                        onChange={(v) => keyword.set(v)}
                      />
                      <CheckRow label="作者名" checked={wname()} onChange={(v) => wname.set(v)} />
                    </View>
                  </View>
                ) : null}
                <SelectField
                  label="ジャンル"
                  value={genreId()}
                  onChange={(value) => genreId.set(value)}
                  items={genreItems()}
                />
                {source() === "narou" ? (
                  <>
                    <SelectField
                      label="種別"
                      value={novelType()}
                      onChange={(value) => novelType.set(value)}
                      items={typeItems()}
                    />
                    <SelectField
                      label="並び順"
                      value={order()}
                      onChange={(value) => order.set(value)}
                      items={orderItems()}
                    />
                    <Field
                      label="除外キーワード"
                      value={notword()}
                      onChange={(value) => notword.set(value)}
                      placeholder="スペース区切りで入力"
                    />
                  </>
                ) : (
                  <>
                    <SelectField
                      label="連載状態"
                      value={serialStatus()}
                      onChange={(value) => serialStatus.set(value)}
                      items={serialItems}
                    />
                    <SelectField
                      label="文字数"
                      value={charRange()}
                      onChange={(value) => charRange.set(value)}
                      items={charItems}
                    />
                  </>
                )}
              </View>
              <Button label="検索する" icon="search" onPress={() => run(true)} />
            </View>
          </Scroll>
        </If>
        <If when={!showForm()}>
          <View style={flex1}>
            <View
              style={{
                ...row,
                gap: space.sm,
                paddingHorizontal: space.lg,
                paddingVertical: space.sm,
              }}
            >
              <Button label="検索条件を変更" variant="outline" onPress={() => showForm.set(true)} />
              <View style={flex1} />
              <If when={loading()}>
                <Text style={{ ...type.caption, color: color.mutedFg() }}>検索中...</Text>
              </If>
              <If when={!loading() && items().length > 0}>
                <Text style={{ ...type.caption, color: color.mutedFg() }}>{`${allCount()}件`}</Text>
              </If>
            </View>
            {error() !== null ? (
              <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.xs }}>
                <Text
                  role="alert"
                  accessibilityLiveRegion="assertive"
                  style={{ ...type.footnote, fontWeight: 600, color: color.destructive() }}
                >
                  {error()?.title}
                </Text>
                <Text style={{ ...type.footnote, color: color.mutedFg() }}>{error()?.message}</Text>
              </View>
            ) : null}
            {searched() && items().length === 0 && !loading() && error() === null ? (
              <EmptyState
                icon="search"
                title="見つかりませんでした"
                description="検索条件を変えてください。"
              />
            ) : null}
            {loading() && items().length === 0 ? (
              <View style={{ ...flex1, justifyContent: "center" }}>
                <Loading />
              </View>
            ) : null}
            <List
              each={works()}
              keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
              estimatedItemSize={92}
              style={flex1}
              contentStyle={{
                paddingTop: space.xs,
                paddingBottom: insets().bottom + space.xl,
              }}
              footer={
                items().length > 0 && items().length < allCount() ? (
                  <View style={{ alignItems: "center", padding: space.md }}>
                    <Button
                      label={loading() ? "読み込み中…" : "もっと見る"}
                      variant="outline"
                      onPress={() => run(false)}
                      disabled={loading()}
                    />
                  </View>
                ) : null
              }
            >
              {(n: () => data.Novel, i: () => number) => (
                <NovelTile
                  novel={n()}
                  place="search"
                  first={i() === 0}
                  last={i() === works().length - 1}
                  inLibrary={libKeys()?.has(`${n().source}:${n().workId}`) ?? false}
                />
              )}
            </List>
          </View>
        </If>
      </View>
    </AppPage>
  );
}
