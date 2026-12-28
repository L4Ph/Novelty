import { computed, List, safeAreaInsets, Scroll, View, type ViewStyle } from "nsh";
import licensesUrl from "../../assets/licenses.json?url";
import { AppPage } from "../components/AppPage";
import { ListItem } from "../ui/Rows";
import { Txt } from "../ui/Txt";
import { flex1, pageEnd, screen, space } from "../ui/theme";
import { nav } from "../store";

const styles = {
  texts: { gap: space.xl, paddingHorizontal: space.page, paddingTop: space.lg } as ViewStyle,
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
        contentStyle={{ paddingBottom: insets().bottom + space.xl }}
        header={
          <Txt kind="small" tone="muted" style={{ padding: space.page }}>
            © 2026 L4Ph — このアプリは以下のオープンソースソフトウェアを使用しています。
          </Txt>
        }
      >
        {(entry: () => Licenses["entries"][number]) => (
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
