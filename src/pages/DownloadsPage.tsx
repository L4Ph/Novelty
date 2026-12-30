import { computed, signal } from "nsh";
import type { Saving } from "novelty-works";
import {
  Button,
  EmptyState,
  Entries,
  Entry,
  EntryTitle,
  Loading,
  middle,
  screen,
  Tabs,
  View,
} from "novelty-ui";
import * as data from "../data";
import { AppPage } from "../components/AppPage";
import { NovelTile } from "../components/NovelTile";
import { SavingState } from "../components/SavingState";
import { keyOf, loadSaved, openWork, savedWorks, savingWorks, titleKey } from "../store";

type Item = { kind: "saving"; it: Saving } | { kind: "saved"; it: data.SavedWork };

function DownloadEntry(props: { item: () => Item }) {
  const saving = () => props.item().it as Saving;
  const saved = () => props.item().it as data.SavedWork;
  const name = () => titleKey(saving(), "downloads");
  return (
    <View>
      <If when={props.item().kind === "saved"}>
        <NovelTile novel={saved().novel} place="downloads" about="">
          <SavingState
            of={{ total: saved().totalEpisodes, current: saved().successCount, error: undefined }}
          />
        </NovelTile>
      </If>
      <If when={props.item().kind === "saving"}>
        <Entry
          title={saving().title}
          label={saving().title}
          onPress={() => openWork(saving(), "downloads")}
        >
          <View testID={name()} sharedBounds={name()}>
            <EntryTitle lines={3}>{saving().title}</EntryTitle>
          </View>
          <SavingState of={saving()} />
        </Entry>
      </If>
    </View>
  );
}

export function DownloadsPage() {
  const tab = signal<"some" | "all">("some");

  const loaded = computed(async () => {
    await loadSaved();
    return true;
  });
  /** Those on their way first, or that stopped short; the others have some episodes. */
  const rows = computed((): Item[] => {
    const saving = savingWorks();
    const keys = new Set(saving.map(keyOf));
    return [
      ...saving.map((it): Item => ({ kind: "saving", it })),
      ...(savedWorks()?.some ?? [])
        .filter((it) => !keys.has(keyOf(it)))
        .map((it): Item => ({ kind: "saved", it })),
    ];
  });
  const whole = () => savedWorks()?.all ?? [];
  const loading = () => savedWorks() === null && loaded.loading();
  const error = () =>
    loaded.error() ? data.toAppError(loaded.error(), "保存した作品を読み込めませんでした") : null;

  return (
    <AppPage title="保存した作品">
      <View style={screen()}>
        <Tabs
          label="保存した作品"
          value={tab()}
          onChange={({ value }) => tab.set(value)}
          options={[
            { value: "some", label: "一部保存済み" },
            { value: "all", label: "全話保存済み" },
          ]}
        />
        <If when={error() !== null}>
          <EmptyState
            icon="warningCircle"
            title={error()?.title ?? "エラーが発生しました"}
            description={error()?.message ?? ""}
            action={<Button label="再試行" variant="secondary" onPress={() => loaded.refetch()} />}
          />
        </If>
        <If when={error() === null && tab() === "some"}>
          <If when={loading()}>
            <View style={middle}>
              <Loading />
            </View>
          </If>
          <If when={savedWorks() !== null && rows().length === 0}>
            <EmptyState icon="downloadSimple" title="一部だけ保存した作品はありません" />
          </If>
          <If when={rows().length > 0}>
            <Entries above="edge" each={rows()} keyOf={(item) => keyOf(item.it)}>
              {(item) => <DownloadEntry item={item} />}
            </Entries>
          </If>
        </If>
        <If when={error() === null && tab() === "all"}>
          <If when={loading()}>
            <View style={middle}>
              <Loading />
            </View>
          </If>
          <If when={savedWorks() !== null && whole().length === 0}>
            <EmptyState icon="downloadSimple" title="全話を保存した作品はありません" />
          </If>
          <If when={whole().length > 0}>
            <Entries above="edge" each={whole()} keyOf={(s) => `${s.source}:${s.workId}`}>
              {(s) => <NovelTile novel={s().novel} place="downloads" />}
            </Entries>
          </If>
        </If>
      </View>
    </AppPage>
  );
}
