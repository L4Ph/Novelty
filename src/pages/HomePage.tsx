import { reduceMotion, safeAreaInsets, signal, View } from "nsh";
import {
  Books,
  BooksFill,
  ClockCounterClockwise,
  ClockCounterClockwiseFill,
  Compass,
  CompassFill,
  DotsThreeCircle,
  DotsThreeCircleFill,
} from "nsh-icon-phosphor";
import { AppPage } from "../components/AppPage";
import { nav } from "../store";
import { TabBar } from "../ui/TabBar";
import { flex1, motion } from "../ui/theme";
import { ExplorePage } from "./ExplorePage";
import { HistoryPage } from "./HistoryPage";
import { LibraryPage } from "./LibraryPage";
import { MorePage } from "./MorePage";

type TabId = "library" | "explore" | "history" | "more";

const TABS: { value: TabId; label: string; icon: string; chosen: string }[] = [
  { value: "library", label: "ライブラリ", icon: Books, chosen: BooksFill },
  { value: "explore", label: "見つける", icon: Compass, chosen: CompassFill },
  {
    value: "history",
    label: "履歴",
    icon: ClockCounterClockwise,
    chosen: ClockCounterClockwiseFill,
  },
  { value: "more", label: "もっと", icon: DotsThreeCircle, chosen: DotsThreeCircleFill },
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
  let held = { top: 0, bottom: 0 };
  // The reader takes the status bar away as it comes in, and this page must not jump below it.
  const edges = () => {
    if (nav.routes().length === 1) held = insets();
    return held;
  };
  const title = () => TABS.find((t) => t.value === active())?.label ?? "Novelty";

  return (
    <AppPage title={title()} headerVisible={false}>
      <View style={{ ...flex1, marginTop: edges().top }}>
        <View
          accessibilityElementsHidden={active() !== "library"}
          importantForAccessibility={active() === "library" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "library")}
        >
          <LibraryPage
            active={active() === "library"}
            onOpenExplore={() => active.set("explore")}
          />
        </View>
        <View
          accessibilityElementsHidden={active() !== "explore"}
          importantForAccessibility={active() === "explore" ? "auto" : "no-hide-descendants"}
          style={tabStyle(active() === "explore")}
        >
          <ExplorePage
            active={active() === "explore"}
            onOpenLibrary={() => active.set("library")}
          />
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
