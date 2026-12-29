import {
  createAnimatedValue,
  reduceMotion,
  safeAreaInsets,
  signal,
  View,
  windowSize,
  type ViewStyle,
} from "nsh";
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
import { PRESSED } from "../ui/physics";
import { flex1 } from "../ui/theme";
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

export function HomePage() {
  const active = signal<TabId>("library");
  /** The tab on its way out. */
  const leaving = signal<TabId | null>(null);
  /** How far aside each tab is. */
  const aside = {
    library: createAnimatedValue(0),
    explore: createAnimatedValue(0),
    history: createAnimatedValue(0),
    more: createAnimatedValue(0),
  };
  const insets = safeAreaInsets();
  let held = { top: 0, bottom: 0 };
  // The reader takes the status bar away as it comes in, and this page must not jump below it.
  const edges = () => {
    if (nav.routes().length === 1) held = insets();
    return held;
  };
  const order = (id: TabId) => TABS.findIndex((t) => t.value === id);
  /** Moves the tab in from its side of the one shown, which leaves by the other. */
  const show = (next: TabId) => {
    const from = active();
    if (next === from) return;
    active.set(next);
    if (reduceMotion()) {
      leaving.set(null);
      aside[next].set(0);
      return;
    }
    const width = order(next) > order(from) ? windowSize().width : -windowSize().width;
    // One that is still leaving turns back from where it is.
    if (leaving() !== next) aside[next].set(width);
    leaving.set(from);
    void aside[from].spring(-width, PRESSED);
    void aside[next].spring(0, PRESSED).then(({ finished }) => {
      if (finished) leaving.set(null);
    });
  };
  const tabStyle = (id: TabId): ViewStyle => ({
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: active() === id || leaving() === id ? 1 : 0,
    translate: [aside[id], 0],
    pointerEvents: active() === id ? "auto" : "none",
  });
  const title = () => TABS.find((t) => t.value === active())?.label ?? "Novelty";

  return (
    <AppPage title={title()} headerVisible={false}>
      <View style={{ ...flex1, marginTop: edges().top }}>
        <View
          testID="tab:library"
          accessibilityElementsHidden={active() !== "library"}
          importantForAccessibility={active() === "library" ? "auto" : "no-hide-descendants"}
          style={tabStyle("library")}
        >
          <LibraryPage active={active() === "library"} onOpenExplore={() => show("explore")} />
        </View>
        <View
          testID="tab:explore"
          accessibilityElementsHidden={active() !== "explore"}
          importantForAccessibility={active() === "explore" ? "auto" : "no-hide-descendants"}
          style={tabStyle("explore")}
        >
          <ExplorePage active={active() === "explore"} onOpenLibrary={() => show("library")} />
        </View>
        <View
          testID="tab:history"
          accessibilityElementsHidden={active() !== "history"}
          importantForAccessibility={active() === "history" ? "auto" : "no-hide-descendants"}
          style={tabStyle("history")}
        >
          <HistoryPage />
        </View>
        <View
          testID="tab:more"
          accessibilityElementsHidden={active() !== "more"}
          importantForAccessibility={active() === "more" ? "auto" : "no-hide-descendants"}
          style={tabStyle("more")}
        >
          <MorePage />
        </View>
      </View>
      <TabBar
        label="メインナビゲーション"
        value={active()}
        options={TABS}
        onChange={show}
        bottom={edges().bottom}
      />
    </AppPage>
  );
}
