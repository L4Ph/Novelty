import { mount } from "nsh";
import { NavStack } from "nsh/base";
import { Window } from "nsh/desktop";
import {
  AboutPage,
  AppearanceSettingsPage,
  DetailPage,
  DownloadsPage,
  HomePage,
  ReaderPage,
  ReaderSettingsPage,
  SearchPage,
  StoragePage,
  loadInitialSettings,
} from "./src/screens";
import { nav } from "./src/state";

function App() {
  loadInitialSettings();
  return (
    <NavStack state={nav} style={{ flex: 1 }}>
      {(route) => {
        switch (route.name) {
          case "home":
            return <HomePage />;
          case "detail":
            return <DetailPage source={route.source} workId={route.workId} />;
          case "reader":
            return <ReaderPage source={route.source} workId={route.workId} episode={route.episode} />;
          case "search":
            return <SearchPage source={route.source} word={route.word} />;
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
        }
      }}
    </NavStack>
  );
}

mount(() => (
  <Window id="main">
    <App />
  </Window>
));
