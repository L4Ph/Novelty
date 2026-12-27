import { computed, effect, mount, Overlay, Text, View } from "nsh";
import { NavStack, Toast, ToastStack } from "nsh/base";
import { Window } from "nsh/desktop";
import { Db } from "novelty-native";
import "./assets/fonts/NotoSansJP.ttf";
import { AboutPage } from "./src/pages/AboutPage";
import { AppearanceSettingsPage, ReaderSettingsPage } from "./src/pages/SettingsPages";
import { AuthorPage } from "./src/pages/AuthorPage";
import { DetailPage } from "./src/pages/DetailPage";
import { DownloadsPage } from "./src/pages/DownloadsPage";
import { HomePage } from "./src/pages/HomePage";
import { LicensesPage } from "./src/pages/LicensesPage";
import { ReaderPage } from "./src/pages/ReaderPage";
import { RecoveryPage } from "./src/pages/RecoveryPage";
import { SearchPage } from "./src/pages/SearchPage";
import { StoragePage } from "./src/pages/StoragePage";
import { radius, color } from "./src/ui/theme";
import {
  advanceToasts,
  blockingLabel,
  bootstrap,
  nav,
  toastEntries,
} from "./src/store";

function Splash() {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: color.bg(),
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        gap: 12,
      }}
    >
      <Text style={{ fontSize: 16, fontWeight: 700, textAlign: "center", color: color.fg() }}>
        読書データを最新の状態に更新しています。
      </Text>
      <Text style={{ fontSize: 13, textAlign: "center", color: color.mutedFg() }}>
        時間がかかる場合がありますが、画面を閉じずにお待ちください。
      </Text>
    </View>
  );
}

function App() {
  const boot = computed(async () => {
    try {
      await Db.open();
      await bootstrap();
      return { error: null as string | null };
    } catch (e) {
      return { error: Db.migrationError() ?? String(e) };
    }
  });

  effect(() => {
    const timer = setInterval(() => advanceToasts(false), 250);
    return () => clearInterval(timer);
  });

  const booting = () => boot() === undefined && boot.loading();

  return (
    <View style={{ flex: 1, backgroundColor: color.bg() }}>
      {booting() ? <Splash /> : null}
      {boot()?.error ? (
        <RecoveryPage report={boot()?.error ?? ""} onRetry={() => boot.refetch()} />
      ) : null}
      {boot() !== undefined && !boot()?.error ? (
        <NavStack state={nav} style={{ flex: 1 }}>
          {(route) => {
            switch (route.name) {
              case "home":
                return <HomePage />;
              case "detail":
                return <DetailPage source={route.source} workId={route.workId} />;
              case "reader":
                return (
                  <ReaderPage
                    source={route.source}
                    workId={route.workId}
                    episode={route.episode}
                  />
                );
              case "search":
                return <SearchPage query={route.query} />;
              case "author":
                return <AuthorPage userId={route.userId} />;
              case "reader-settings":
                return <ReaderSettingsPage />;
              case "appearance-settings":
                return <AppearanceSettingsPage />;
              case "storage":
                return <StoragePage />;
              case "downloads":
                return <DownloadsPage />;
              case "about":
                return <AboutPage />;
              case "licenses":
                return <LicensesPage />;
            }
          }}
        </NavStack>
      ) : null}
      {blockingLabel() !== null ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.55)",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            gap: 10,
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: 700, textAlign: "center", color: "#ffffff" }}>
            {blockingLabel() ?? ""}
          </Text>
          <Text style={{ fontSize: 13, textAlign: "center", color: "#d0d7de" }}>
            時間がかかる場合がありますが、画面を閉じずにお待ちください。
          </Text>
        </View>
      ) : null}
      <Overlay placement="bottom" align="center" margin={96}>
        <ToastStack placement="bottomCenter" style={{ alignItems: "center" }}>
          <Each of={toastEntries()}>
            {(t: () => { id: string; message: string; status: "starting" | "present" | "ending" }) => (
              <Toast
                transitionStatus={t().status}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  borderRadius: radius.lg(),
                  borderWidth: 1,
                  borderColor: color.border(),
                  backgroundColor: color.popover(),
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  opacity: t().status === "present" ? 1 : 0,
                  transform: t().status === "present" ? "translateY(0px)" : "translateY(8px)",
                  transitionProperty: "opacity, transform",
                  transitionDuration: 180,
                }}
              >
                <Text style={{ fontSize: 13, color: color.popoverFg() }}>{t().message}</Text>
              </Toast>
            )}
          </Each>
        </ToastStack>
      </Overlay>
    </View>
  );
}

mount(() => (
  <Window id="main">
    <App />
  </Window>
));
