import { computed, List, safeAreaInsets, Scroll, View, type ViewStyle } from "nsh";
import { flex1, ListItem, pageEnd, screen, space, Txt } from "novelty-ui";
import licensesUrl from "../../assets/licenses.json?url";
import { AppPage } from "../components/AppPage";
import { nav } from "../store";

const styles = {
  /** The rows are as in a group; on the paper their text stands where the page's does. */
  rows: { paddingHorizontal: space.sm },
  texts: { gap: space.xl, paddingHorizontal: space.lg, paddingTop: space.md } satisfies ViewStyle,
};

/** `assets/licenses.json`, written by `mise run licenses`. */
interface Licenses {
  /** `texts` are indexes into the texts below. */
  entries: { name: string; license: string; texts: number[] }[];
  texts: string[];
}

export function LicensesPage() {
  const insets = safeAreaInsets();
  const licenses = computed(async (): Promise<Licenses> => (await fetch(licensesUrl)).json());
  const entries = () => licenses()?.entries ?? [];
  return (
    <AppPage title="オープンソースライセンス">
      <List
        each={entries()}
        keyExtractor={(entry: Licenses["entries"][number]) => entry.name}
        estimatedItemSize={64}
        style={flex1}
        contentStyle={{ ...styles.rows, paddingBottom: insets().bottom + space.xl }}
        header={
          <Txt kind="small" tone="muted" style={{ margin: space.md }}>
            {"© 2026 L4Ph\nこのアプリは以下のオープンソースソフトウェアを使用しています。"}
          </Txt>
        }
      >
        {(entry: () => Licenses["entries"][number], i: () => number) => (
          // The first has no row above it: its line is cut off.
          <View style={{ overflow: i() === 0 ? "hidden" : "visible" }}>
            <ListItem
              title={entry().name}
              subtitle={entry().license}
              style={{ marginTop: i() === 0 ? -1 : 0 }}
              onPress={() =>
                nav.push({
                  name: "license",
                  title: entry().name,
                  texts: entry().texts.map((i) => licenses()?.texts[i] ?? ""),
                })
              }
            />
          </View>
        )}
      </List>
    </AppPage>
  );
}

export function LicensePage(props: { title: string; texts: string[] }) {
  return (
    <AppPage title={props.title}>
      <Scroll style={screen()}>
        <View style={[pageEnd, styles.texts]}>
          {props.texts.map((text) => (
            <Txt kind="small">{text}</Txt>
          ))}
        </View>
      </Scroll>
    </AppPage>
  );
}
