import { computed, effect, mount, View, type ViewStyle } from "nsh";
import { NavStack } from "nsh/base";
import { Window } from "nsh/desktop";
import { setLocale } from "nsh/i18n";
import "./assets/fonts/NotoSansJP.ttf";
import { Db } from "novelty-native";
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
import { StoragePage } from "./src/pages/StoragePage";
import { BlockingDialog, DialogHost } from "./src/ui/Dialog";
import { Loading } from "./src/ui/Loading";
import { TAB_BAR } from "./src/ui/TabBar";
import { ToastViewport } from "./src/ui/Toast";
import { advanceToasts, toastEntries, toastPaused } from "./src/ui/toasts";
import { Txt } from "./src/ui/Txt";
import { center, flex1, screen, space } from "./src/ui/theme";
import { blockingLabel, bootstrap, nav } from "./src/store";

setLocale("ja");

const styles = {
  splash: (): ViewStyle => ({ ...screen(), ...center, padding: space.xl }),
};

function Splash() {
  return (
    <View style={styles.splash()}>
      <Loading label="読書データを更新しています" />
      <Txt kind="small" tone="muted" style={{ textAlign: "center" }}>
        時間がかかる場合がありますが、画面を閉じずにお待ちください。
      </Txt>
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
      const report = Db.migrationError() ?? (e instanceof Error ? e.message : String(e));
      return { error: report };
    }
  });

  effect(() => {
    const timer = setInterval(() => advanceToasts(toastPaused()), 250);
    return () => clearInterval(timer);
  });

  return (
    <View style={screen()}>
      <If when={boot.loading()}>
        <Splash />
      </If>
      <If when={!boot.loading() && boot()?.error !== null && boot()?.error !== undefined}>
        <RecoveryPage report={boot()?.error ?? ""} onRetry={() => boot.refetch()} />
      </If>
      <If when={!boot.loading() && boot() !== undefined && boot()?.error === null}>
        <NavStack state={nav} style={flex1}>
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
      <DialogHost />
      <BlockingDialog label={blockingLabel()} />
      <ToastViewport entries={toastEntries()} above={nav.routes().length === 1 ? TAB_BAR : 0} />
    </View>
  );
}

mount(() => (
  <Window id="main">
    <App />
  </Window>
));
