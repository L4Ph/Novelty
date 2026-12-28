import { reduceMotion, safeAreaInsets, signal, View } from "nsh";
import { AppPage } from "../components/AppPage";
import { nav } from "../store";
import type { IconName } from "../ui/Icon";
import { TabBar } from "../ui/TabBar";
import { flex1, motion } from "../ui/theme";
import { ExplorePage } from "./ExplorePage";
import { HistoryPage } from "./HistoryPage";
import { LibraryPage } from "./LibraryPage";
import { MorePage } from "./MorePage";

type TabId = "library" | "explore" | "history" | "more";

const TABS: { value: TabId; label: string; icon: IconName }[] = [
  { value: "library", label: "ライブラリ", icon: "library" },
  { value: "explore", label: "見つける", icon: "compass" },
  { value: "history", label: "履歴", icon: "history" },
  { value: "more", label: "もっと", icon: "more-horizontal" },
];

const tabStyle = (selected: boolean, top = 0) => ({
  position: "absolute" as const,
  top,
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
  const onInk = signal(false);
  const insets = safeAreaInsets();
  let held = { top: 0, bottom: 0 };
  // The reader takes the status bar away as it comes in, and this page must not jump below it.
  const edges = () => {
    if (nav.routes().length === 1) held = insets();
    return held;
  };
  const title = () => TABS.find((t) => t.value === active())?.label ?? "Novelty";

  return (
    <AppPage
      title={title()}
      headerVisible={false}
      statusBarLight={active() === "library" && onInk()}
    >
      <View style={{ ...flex1, position: "relative" }}>
        <View
          accessibilityElementsHidden={active() !== "library"}
          importantForAccessibility={active() === "library" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "library")}
        >
          <LibraryPage
            top={edges().top}
            onInk={onInk()}
            onInkChange={onInk.set}
            onOpenExplore={() => active.set("explore")}
          />
        </View>
        <View
          accessibilityElementsHidden={active() !== "explore"}
          importantForAccessibility={active() === "explore" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "explore", edges().top)}
        >
          <ExplorePage onOpenLibrary={() => active.set("library")} />
        </View>
        <View
          accessibilityElementsHidden={active() !== "history"}
          importantForAccessibility={active() === "history" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "history", edges().top)}
        >
          <HistoryPage />
        </View>
        <View
          accessibilityElementsHidden={active() !== "more"}
          importantForAccessibility={active() === "more" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "more", edges().top)}
        >
          <MorePage />
        </View>
      </View>
      <TabBar
        label="メインナビゲーション"
        value={active()}
        options={TABS}
        onChange={active.set}
        bottom={edges().bottom}
      />
    </AppPage>
  );
}
