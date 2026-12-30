import { computed, mount, untracked } from "nsh";
import { NavStack } from "nsh/base";
import { Window } from "nsh/desktop";
import { setLocale } from "nsh/i18n";
import "./assets/fonts/IBMPlexSansJP-Medium.ttf";
import "./assets/fonts/IBMPlexSansJP-Regular.ttf";
import "./assets/fonts/IBMPlexSansJP-SemiBold.ttf";
import {
  BlockingDialog,
  center,
  DialogHost,
  flex1,
  Inset,
  Loading,
  screen,
  ToastViewport,
  Txt,
  View,
} from "novelty-ui";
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
import { blockingLabel, lookForUpdate, nav, start } from "./src/store";

setLocale("ja");

function Splash() {
  return (
    <View style={[screen(), center]}>
      <Loading label="データを準備しています…" />
      <Inset>
        <Txt kind="small" tone="muted" center>
          時間がかかることがあります。アプリを閉じずにお待ちください。
        </Txt>
      </Inset>
    </View>
  );
}

function App() {
  const boot = computed(async () => {
    try {
      await start();
      return { error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    } finally {
      // After a start that failed too: a newer version may be what repairs it.
      untracked(() => void lookForUpdate(true));
    }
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
      <ToastViewport overTabs={nav.routes().length === 1} />
    </View>
  );
}

mount(() => (
  <Window id="main">
    <App />
  </Window>
));
