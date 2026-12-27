import { reduceMotion, Text, type JSX } from "nsh";
import { NavPage } from "nsh/base";
import { PageHeader } from "./PageHeader";
import { color, screen, type } from "../ui/theme";

/** A NavPage with the app's header styling on every platform. */
export function AppPage(props: {
  title: string;
  children?: JSX.Element;
  headerVisible?: boolean;
  headerRight?: JSX.Element;
  headerTitle?: JSX.Element;
  statusBarHidden?: boolean;
  onBackPress?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <NavPage
      title={props.title}
      header={<PageHeader title={props.title} headerRight={props.headerRight} />}
      headerTitle={
        props.headerTitle ?? (
          <Text style={{ ...type.callout, fontWeight: 600, color: color.fg() }}>{props.title}</Text>
        )
      }
      headerRight={props.headerRight}
      headerVisible={props.headerVisible}
      headerStyle={{
        backgroundColor: color.bg(),
        color: color.fg(),
        tintColor: color.primary(),
      }}
      statusBar={props.statusBarHidden === true ? { hidden: true } : undefined}
      animation={reduceMotion() ? "none" : "slide"}
      onBackPress={props.onBackPress}
      onDismiss={props.onDismiss}
      style={screen()}
    >
      {props.children}
    </NavPage>
  );
}
