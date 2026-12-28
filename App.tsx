import { computed, effect, mount, Text, View } from "nsh";
import { NavStack } from "nsh/base";
import { Window } from "nsh/desktop";
import { setLocale } from "nsh/i18n";
import "./assets/fonts/NotoSansJP.ttf";
import * as data from "./src/data";
import { AboutPage } from "./src/pages/AboutPage";
import { AppearanceSettingsPage, ReaderSettingsPage } from "./src/pages/SettingsPages";
import { AuthorPage } from "./src/pages/AuthorPage";
import { DetailPage } from "./src/pages/DetailPage";
import { DownloadsPage } from "./src/pages/DownloadsPage";
import { GalleryPage } from "./src/pages/GalleryPage";
import { HomePage } from "./src/pages/HomePage";
import { LicensePage, LicensesPage } from "./src/pages/LicensesPage";
import { ReaderPage } from "./src/pages/ReaderPage";
import { RecoveryPage } from "./src/pages/RecoveryPage";
import { SearchPage } from "./src/pages/SearchPage";
import { StoragePage } from "./src/pages/StoragePage";
import { BlockingDialog } from "./src/ui/Dialog";
import { Loading } from "./src/ui/Loading";
import { ToastViewport } from "./src/ui/Toast";
import { color, flex1, screen, space, type } from "./src/ui/theme";
import {
  advanceToasts,
  blockingLabel,
  bootstrap,
  nav,
  toastEntries,
  toastPaused,
} from "./src/store";

setLocale("ja");

function Splash() {
  return (
    <View
      style={{
        ...screen(),
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: space.xl,
        gap: space.md,
      }}
    >
      <Loading label="読書データを更新しています" />
      <Text style={{ ...type.footnote, textAlign: "center", color: color.mutedFg() }}>
        時間がかかる場合がありますが、画面を閉じずにお待ちください。
      </Text>
    </View>
  );
}

function App() {
  const boot = computed(async () => {
    try {
      await data.openDatabase();
      await bootstrap();
      return { error: null as string | null };
    } catch (e) {
      const report = data.migrationError() ?? (e instanceof Error ? e.message : String(e));
      return { error: report };
    }
  });

  effect(() => {
    const timer = setInterval(() => advanceToasts(toastPaused()), 250);
    return () => clearInterval(timer);
  });

  return (
    <View style={{ ...flex1, backgroundColor: color.bg() }}>
      <If when={boot.loading()}>
        <Splash />
      </If>
      <If when={!boot.loading() && boot()?.error !== null && boot()?.error !== undefined}>
        <RecoveryPage report={boot()?.error ?? ""} onRetry={() => boot.refetch()} />
      </If>
      <If when={!boot.loading() && boot() !== undefined && boot()?.error === null}>
        <NavStack state={nav} style={{ flex: 1 }}>
          {(route) => {
            switch (route.name) {
              case "home":
                return <HomePage />;
              case "detail":
                return (
                  <DetailPage
                    source={route.source}
                    workId={route.workId}
                    title={route.title}
                    place={route.place}
                  />
                );
              case "reader":
                return (
                  <ReaderPage
                    source={route.source}
                    workId={route.workId}
                    episode={route.episode}
                    place={route.place}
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
              case "license":
                return <LicensePage title={route.title} texts={route.texts} />;
              case "gallery":
                return <GalleryPage />;
            }
          }}
        </NavStack>
      </If>
      <BlockingDialog label={blockingLabel()} />
      <ToastViewport entries={toastEntries()} />
    </View>
  );
}

mount(() => (
  <Window id="main">
    <App />
  </Window>
));
