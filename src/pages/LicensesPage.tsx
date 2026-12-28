import { computed, List, safeAreaInsets, Scroll, Text, View } from "nsh";
import licensesUrl from "../../assets/licenses.json?url";
import { AppPage } from "../components/AppPage";
import { ListItem } from "../ui/ListItem";
import { cardRow, color, flex1, screen, space, type } from "../ui/theme";
import { nav } from "../store";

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
          <Text style={{ padding: space.lg, ...type.caption, color: color.mutedFg() }}>
            © 2026 L4Ph — このアプリは以下のオープンソースソフトウェアを使用しています。
          </Text>
        }
      >
        {(entry: () => Licenses["entries"][number], index: () => number) => (
          <View style={cardRow(index() === 0, index() === entries().length - 1)}>
            {/* The line the row draws below it goes under the edge of the card. */}
            <View style={{ marginBottom: -1 }}>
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
            </View>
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
        <View
          style={{
            padding: space.lg,
            paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)",
            gap: space.xl,
          }}
        >
          {props.texts.map((text) => (
            <Text style={{ ...type.footnote, lineHeight: 20, color: color.fg() }}>{text}</Text>
          ))}
        </View>
      </Scroll>
    </AppPage>
  );
}
