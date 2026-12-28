import { Scroll, Text, View } from "nsh";
import { AppPage } from "../components/AppPage";
import { ListGroup } from "../ui/Surface";
import { color, divider, screen, space, type } from "../ui/theme";

// shortcut: what the app takes directly; list the crates below them, with their texts, before a store release.
const LICENSES = [
  { name: "Native Shell (NSH)", license: "Apache License 2.0" },
  { name: "Noto Sans JP", license: "SIL Open Font License 1.1" },
  { name: "源暎こぶり明朝 (GenEi Koburi Mincho)", license: "SIL Open Font License 1.1" },
  { name: "Lucide", license: "ISC License" },
  { name: "SQLite", license: "Public Domain" },
  { name: "SQLx", license: "MIT OR Apache-2.0" },
  { name: "Reylo", license: "MIT License" },
  { name: "Tokio", license: "MIT License" },
  { name: "Serde / serde_json", license: "MIT OR Apache-2.0" },
];

export function LicensesPage() {
  return (
    <AppPage title="オープンソースライセンス">
      <Scroll style={screen()}>
        <View style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}>
          <Text style={{ padding: space.lg, ...type.caption, color: color.mutedFg() }}>
            © 2026 L4Ph — このアプリは以下のオープンソースソフトウェアを使用しています。
          </Text>
          <ListGroup>
            {LICENSES.map((l) => (
              <View
                style={{ paddingHorizontal: space.lg, paddingVertical: space.md, ...divider() }}
              >
                <Text style={{ ...type.bodyStrong, color: color.fg() }}>{l.name}</Text>
                <Text style={{ marginTop: 2, ...type.caption, color: color.mutedFg() }}>
                  {l.license}
                </Text>
              </View>
            ))}
          </ListGroup>
        </View>
      </Scroll>
    </AppPage>
  );
}
