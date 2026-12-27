import { isAvailable, Icon as TabIcon, TabBar, type TabBarItem } from "nsh/mobile";
import { signal, View } from "nsh";
import { AppPage } from "../components/AppPage";
import { Tabs } from "../ui/Tabs";
import { color, dividerTop, flex1 } from "../ui/theme";
import {
  compassSvg,
  historySvg,
  librarySvg,
  more_horizontalSvg,
} from "../ui/tabIcons";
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

export function HomePage() {
  const active = signal<TabId>("library");
  const title = () => TABS.find((t) => t.id === active())?.label ?? "Novelty";
  const selectedIndex = () => TABS.findIndex((t) => t.id === active());

  return (
    <AppPage title={title()}>
      <View style={flex1}>
        <View style={[flex1, { display: active() === "library" ? "flex" : "none" }]}>
          <LibraryPage onOpenExplore={() => active.set("explore")} />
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
      {isAvailable ? (
        <TabBar
          items={TAB_BAR_ITEMS}
          selectedIndex={selectedIndex()}
          onChange={({ index }) => {
            const next = TABS[index];
            if (next) active.set(next.id);
          }}
          style={{ backgroundColor: color.bg() }}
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
