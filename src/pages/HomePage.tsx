import { isAvailable, Icon as TabIcon, TabBar, type TabBarItem } from "nsh/mobile";
import { reduceMotion, safeAreaInsets, signal, View } from "nsh";
import { AppPage } from "../components/AppPage";
import { nav } from "../store";
import { Tabs } from "../ui/Tabs";
import { color, dividerTop, flex1, motion } from "../ui/theme";
import { compassSvg, historySvg, librarySvg, more_horizontalSvg } from "../ui/tabIcons";
import { ExplorePage } from "./ExplorePage";
import { HistoryPage } from "./HistoryPage";
import { LibraryPage } from "./LibraryPage";
import { MorePage } from "./MorePage";

type TabId = "library" | "explore" | "history" | "more";

const TABS: { id: TabId; label: string }[] = [
  { id: "library", label: "ライブラリ" },
  { id: "explore", label: "見つける" },
  { id: "history", label: "履歴" },
  { id: "more", label: "もっと" },
];

const TAB_BAR_ITEMS: TabBarItem[] = [
  { title: "ライブラリ", icon: <TabIcon svg={librarySvg} /> },
  { title: "見つける", icon: <TabIcon svg={compassSvg} /> },
  { title: "履歴", icon: <TabIcon svg={historySvg} /> },
  { title: "もっと", icon: <TabIcon svg={more_horizontalSvg} /> },
];

const tabStyle = (selected: boolean) => ({
  position: "absolute" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  opacity: selected ? 1 : 0,
  translate: selected ? ([0, 0] as [number, number]) : ([0, 8] as [number, number]),
  pointerEvents: selected ? ("auto" as const) : ("none" as const),
  transitionProperty: "opacity, transform",
  transitionDuration: reduceMotion() ? 0 : motion.base,
  transitionTimingFunction: motion.easeOut,
});

export function HomePage() {
  const active = signal<TabId>("library");
  const insets = safeAreaInsets();
  let top = 0;
  // The reader takes the status bar away as it comes in, and this page must not jump below it.
  const statusBar = () => {
    if (nav.routes().length === 1) top = insets().top;
    return top;
  };
  const title = () => TABS.find((t) => t.id === active())?.label ?? "Novelty";
  const selectedIndex = () => TABS.findIndex((t) => t.id === active());

  return (
    <AppPage title={title()} headerVisible={false}>
      <View style={{ ...flex1, position: "relative", marginTop: statusBar() }}>
        <View
          accessibilityElementsHidden={active() !== "library"}
          importantForAccessibility={active() === "library" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "library")}
        >
          <LibraryPage onOpenExplore={() => active.set("explore")} />
        </View>
        <View
          accessibilityElementsHidden={active() !== "explore"}
          importantForAccessibility={active() === "explore" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "explore")}
        >
          <ExplorePage onOpenLibrary={() => active.set("library")} />
        </View>
        <View
          accessibilityElementsHidden={active() !== "history"}
          importantForAccessibility={active() === "history" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "history")}
        >
          <HistoryPage />
        </View>
        <View
          accessibilityElementsHidden={active() !== "more"}
          importantForAccessibility={active() === "more" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "more")}
        >
          <MorePage />
        </View>
      </View>
      {isAvailable ? (
        <TabBar
          items={TAB_BAR_ITEMS}
          selectedIndex={selectedIndex()}
          onChange={({ index }) => {
            const next = TABS[index];
            if (next) active.set(next.id);
          }}
          style={{ ...dividerTop(), backgroundColor: color.card() }}
        />
      ) : (
        <Tabs
          label="メインナビゲーション"
          value={active()}
          options={TABS.map((t) => ({ value: t.id, label: t.label }))}
          onChange={(value) => active.set(value as TabId)}
          indicator={false}
        />
      )}
    </AppPage>
  );
}
