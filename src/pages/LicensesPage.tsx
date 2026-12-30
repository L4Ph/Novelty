import { computed } from "nsh";
import { Entries, Inset, ListItem, PageScroll, Txt } from "novelty-ui";
import licensesUrl from "../../assets/licenses.json?url";
import { AppPage } from "../components/AppPage";
import { nav } from "../store";

/** `assets/licenses.json`, written by `mise run licenses`. */
interface Licenses {
  /** `texts` are indexes into the texts below. */
  entries: { name: string; license: string; texts: number[] }[];
  texts: string[];
}

export function LicensesPage() {
  const licenses = computed(async (): Promise<Licenses> => (await fetch(licensesUrl)).json());
  const entries = () => licenses()?.entries ?? [];
  return (
    <AppPage title="オープンソースライセンス">
      <Entries
        above="edge"
        each={entries()}
        keyOf={(entry) => entry.name}
        header={
          <Inset>
            <Txt kind="small" tone="muted">
              {"© 2026 L4Ph\nこのアプリは以下のオープンソースソフトウェアを使用しています。"}
            </Txt>
          </Inset>
        }
      >
        {(entry) => (
          <ListItem
            title={entry().name}
            subtitle={entry().license}
            onPress={() =>
              nav.push({
                name: "license",
                title: entry().name,
                texts: entry().texts.map((i) => licenses()?.texts[i] ?? ""),
              })
            }
          />
        )}
      </Entries>
    </AppPage>
  );
}

export function LicensePage(props: { title: string; texts: string[] }) {
  return (
    <AppPage title={props.title}>
      <PageScroll above="edge">
        <Inset gap="xl">
          {props.texts.map((text) => (
            <Txt kind="small">{text}</Txt>
          ))}
        </Inset>
      </PageScroll>
    </AppPage>
  );
}
