import { announce, computed, List, Scroll, signal, View, type ViewStyle } from "nsh";
import { BackHandler } from "nsh/mobile";
import {
  Button,
  CheckRow,
  EmptyState,
  Field,
  flex1,
  IconButton,
  Loading,
  middle,
  row,
  SelectField,
  Separator,
  Sheet,
  space,
  Tabs,
  TitleBar,
  Txt,
} from "novelty-ui";
import * as data from "../data";
import { inLibrary, nav, search, searchLibrary, settings, type Place } from "../store";
import { NovelTile } from "./NovelTile";

const styles = {
  form: { flexShrink: 1 } satisfies ViewStyle,
  fields: { gap: space.md, padding: space.lg } satisfies ViewStyle,
  targets: { gap: space.xs } satisfies ViewStyle,
  checks: { ...row, flexWrap: "wrap", columnGap: space.md } satisfies ViewStyle,
  found: { marginHorizontal: space.lg, marginTop: space.md },
  more: { alignItems: "center", padding: space.md } satisfies ViewStyle,
};

export type SearchScope = "site" | "library";

/** A search on a tab: its form in a sheet, its results in place of the tab's list. */
export function createSearch(active: () => boolean, scope: SearchScope = "site") {
  const source = signal<data.Source>("narou");
  const word = signal("");
  const notword = signal("");
  const title = signal(false);
  const ex = signal(false);
  const keyword = signal(false);
  const wname = signal(false);
  const genreId = signal("");
  const novelType = signal("");
  const order = signal("new");
  const serialStatus = signal("");
  const charRange = signal("");
  const formOpen = signal(false);
  const shown = signal(false);
  const items = signal<data.Novel[]>([]);
  const allCount = signal(0);
  const page = signal(1);
  const loading = signal(false);
  const error = signal<data.AppError | null>(null);
  let generation = 0;

  const run = (reset: boolean) => {
    formOpen.set(false);
    shown.set(true);
    if (scope === "site" && settings().isOfflineMode) {
      error.set({
        title: "オフラインモード中は検索できません",
        message: "オフラインモードをオフにすると検索できます。",
      });
      return;
    }
    if (scope === "library" && !reset) return;
    if (reset) {
      items.set([]);
      allCount.set(0);
    }
    const nextPage = reset ? 1 : page();
    generation += 1;
    const current = generation;
    loading.set(true);
    error.set(null);
    const answer: Promise<data.Listed> =
      scope === "library"
        ? searchLibrary(word()).then((novels) => ({
            novels,
            hasMore: false,
            allCount: novels.length,
          }))
        : search(
            {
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
            },
            nextPage,
          );
    answer
      .then((res) => {
        if (generation !== current) return;
        items.set(reset ? res.novels : [...items(), ...res.novels]);
        allCount.set(res.allCount);
        page.set(nextPage + 1);
        if (reset) announce(`${res.allCount}件の作品が見つかりました`);
      })
      .catch((e) => {
        if (generation === current) {
          error.set(
            data.toAppError(
              e,
              scope === "library" ? "ライブラリを検索できませんでした" : "検索できませんでした",
            ),
          );
        }
      })
      .finally(() => {
        if (generation === current) loading.set(false);
      });
  };

  const switchSource = (src: data.Source) => {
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

  const close = () => {
    generation += 1;
    loading.set(false);
    shown.set(false);
  };
  // Back goes from the results to the tab's own list, as from a page.
  BackHandler.on("press", () => {
    if (!shown() || !active() || nav.routes().length > 1) return false;
    close();
    return true;
  });

  return {
    scope,
    source,
    switchSource,
    word,
    notword,
    title,
    ex,
    keyword,
    wname,
    genreId,
    novelType,
    order,
    serialStatus,
    charRange,
    formOpen,
    shown,
    items,
    allCount,
    loading,
    error,
    run,
    close,
    /** Asks what to look for on `site`, when a site is searched. */
    ask: (site?: data.Source) => {
      if (site) switchSource(site);
      formOpen.set(true);
    },
  };
}

type Search = ReturnType<typeof createSearch>;

export function SearchForm(props: { search: Search }) {
  const {
    scope,
    source,
    switchSource,
    word,
    notword,
    title,
    ex,
    keyword,
    wname,
    genreId,
    novelType,
    order,
    serialStatus,
    charRange,
    formOpen,
    run,
  } = props.search;
  const genreItems = () => [
    { value: "", title: "指定なし" },
    ...data.GENRES[source()].map((g) => ({ value: g.id, title: g.name })),
  ];

  const typeItems = () => [
    { value: "", title: "指定なし" },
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
    <Sheet
      title={scope === "library" ? "ライブラリを検索" : "検索"}
      open={formOpen()}
      onClose={() => formOpen.set(false)}
      footer={<Button label="検索する" icon="magnifyingGlass" onPress={() => run(true)} />}
    >
      {scope === "site" ? (
        <Tabs
          label="検索するサイト"
          value={source()}
          onChange={({ value }) => switchSource(value)}
          options={[
            { value: "narou", label: "なろう" },
            { value: "kakuyomu", label: "カクヨム" },
          ]}
        />
      ) : null}
      <Scroll style={styles.form} contentStyle={styles.fields}>
        <>
          <>
            <Field
              label="検索キーワード"
              value={word()}
              onChange={({ value }) => word.set(value)}
              placeholder={
                scope === "library" ? "タイトル、作者名、あらすじ" : "タイトル、作者名など"
              }
              search
              onSubmit={() => run(true)}
            />
            {scope === "site" && source() === "narou" ? (
              <View style={styles.targets}>
                <Txt kind="small" weight="semibold">
                  検索対象
                </Txt>
                <View style={styles.checks}>
                  <CheckRow
                    label="タイトル"
                    checked={title()}
                    onChange={({ checked }) => title.set(checked)}
                  />
                  <CheckRow
                    label="あらすじ"
                    checked={ex()}
                    onChange={({ checked }) => ex.set(checked)}
                  />
                  <CheckRow
                    label="キーワード"
                    checked={keyword()}
                    onChange={({ checked }) => keyword.set(checked)}
                  />
                  <CheckRow
                    label="作者名"
                    checked={wname()}
                    onChange={({ checked }) => wname.set(checked)}
                  />
                </View>
              </View>
            ) : null}
            {scope === "site" ? (
              <>
                <SelectField
                  label="ジャンル"
                  value={genreId()}
                  onChange={({ value }) => genreId.set(value)}
                  items={genreItems()}
                />
                {source() === "narou" ? (
                  <>
                    <SelectField
                      label="作品の種類"
                      value={novelType()}
                      onChange={({ value }) => novelType.set(value)}
                      items={typeItems()}
                    />
                    <SelectField
                      label="並び順"
                      value={order()}
                      onChange={({ value }) => order.set(value)}
                      items={orderItems()}
                    />
                    <Field
                      label="除外キーワード"
                      value={notword()}
                      onChange={({ value }) => notword.set(value)}
                      placeholder="スペース区切りで入力"
                    />
                  </>
                ) : (
                  <>
                    <SelectField
                      label="連載状況"
                      value={serialStatus()}
                      onChange={({ value }) => serialStatus.set(value)}
                      items={serialItems}
                    />
                    <SelectField
                      label="文字数"
                      value={charRange()}
                      onChange={({ value }) => charRange.set(value)}
                      items={charItems}
                    />
                  </>
                )}
              </>
            ) : null}
          </>
        </>
      </Scroll>
    </Sheet>
  );
}

export function SearchResults(props: { search: Search; place: Place }) {
  const { word, items, allCount, loading, error, run, close, formOpen } = props.search;
  const works = computed(() => data.uniqueWorks(items()));
  return (
    <View style={flex1}>
      <TitleBar title={word() ? `「${word()}」の検索結果` : "検索結果"}>
        <IconButton
          icon="slidersHorizontal"
          label="検索条件を変更"
          onPress={() => formOpen.set(true)}
        />
        <IconButton icon="x" label="検索を閉じる" onPress={close} />
      </TitleBar>
      <If when={error() !== null}>
        <EmptyState
          icon="warningCircle"
          title={error()?.title ?? ""}
          description={error()?.message}
          action={<Button label="再試行" variant="secondary" onPress={() => run(true)} />}
        />
      </If>
      <If when={loading() && items().length === 0}>
        <View style={middle}>
          <Loading />
        </View>
      </If>
      <If when={error() === null && !loading() && items().length === 0}>
        <EmptyState
          icon="magnifyingGlass"
          title="作品が見つかりませんでした"
          description="検索条件を変えてみてください。"
        />
      </If>
      <If when={error() === null && items().length > 0}>
        <List
          each={works()}
          keyExtractor={(n: data.Novel) => `${n.source}:${n.workId}`}
          estimatedItemSize={92}
          separator={() => <Separator />}
          style={flex1}
          contentStyle={{ paddingBottom: space.xl }}
          header={
            <Txt kind="small" tone="muted" style={styles.found}>
              {`${allCount()}件`}
            </Txt>
          }
          footer={
            items().length < allCount() ? (
              <View style={styles.more}>
                <Button
                  label={loading() ? "読み込み中…" : "もっと見る"}
                  variant="secondary"
                  onPress={() => run(false)}
                  disabled={loading()}
                />
              </View>
            ) : null
          }
        >
          {(n: () => data.Novel) => (
            <NovelTile novel={n()} place={props.place} inLibrary={inLibrary(n())} />
          )}
        </List>
      </If>
    </View>
  );
}
