import { Tab, Tabs } from "nsh/base";
import { signal, Text, View } from "nsh";
import { AppPage } from "../components/AppPage";
import { Icon, type IconName } from "../ui/Icon";
import { center, color, dividerTop, flex1, row } from "../ui/theme";
import { ExplorePage } from "./ExplorePage";
import { HistoryPage } from "./HistoryPage";
import { LibraryPage } from "./LibraryPage";
import { MorePage } from "./MorePage";

type TabId = "library" | "explore" | "history" | "more";

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: "library", label: "ライブラリ", icon: "library" },
  { id: "explore", label: "見つける", icon: "compass" },
  { id: "history", label: "履歴", icon: "history" },
  { id: "more", label: "もっと", icon: "more-horizontal" },
];

export function HomePage() {
  const active = signal<TabId>("library");
  const title = () => TABS.find((t) => t.id === active())?.label ?? "Novelty";

  return (
    <AppPage title={title()}>
      <View style={flex1}>
        <View style={[flex1, { display: active() === "library" ? "flex" : "none" }]}>
          <LibraryPage />
        </View>
        <View style={[flex1, { display: active() === "explore" ? "flex" : "none" }]}>
          <ExplorePage onOpenLibrary={() => active.set("library")} />
        </View>
        <View style={[flex1, { display: active() === "history" ? "flex" : "none" }]}>
          <HistoryPage />
        </View>
        <View style={[flex1, { display: active() === "more" ? "flex" : "none" }]}>
          <MorePage />
        </View>
      </View>
      <Tabs
        orientation="horizontal"
        accessibilityLabel="メインナビゲーション"
        style={[{ ...row, backgroundColor: color.bg() }, dividerTop()]}
      >
        {TABS.map((tab) => {
          const selected = active() === tab.id;
          return (
            <Tab
              selected={selected}
              onPress={() => active.set(tab.id)}
              accessibilityLabel={tab.label}
              style={{
                ...center,
                ...flex1,
                minHeight: 56,
                flexDirection: "column",
                gap: 4,
                paddingHorizontal: 4,
                paddingVertical: 8,
                backgroundColor: selected ? color.accent() : "transparent",
              }}
              activeStyle={{ opacity: 0.7 }}
            >
              <>
                <Icon
                  name={tab.icon}
                  size="sm"
                  color={selected ? color.primary() : color.mutedFg()}
                />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: selected ? color.primary() : color.mutedFg(),
                  }}
                >
                  {tab.label}
                </Text>
              </>
            </Tab>
          );
        })}
      </Tabs>
    </AppPage>
  );
}
