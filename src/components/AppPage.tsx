import { Text, type JSX } from "nsh";
import { NavPage } from "nsh/base";
import { PageHeader } from "./PageHeader";
import { color, screen } from "../ui/theme";

/** A NavPage with the app's header styling on every platform. */
export function AppPage(props: {
  title: string;
  children?: JSX.Element;
  headerVisible?: boolean;
  headerRight?: JSX.Element;
  statusBarHidden?: boolean;
}) {
  return (
    <NavPage
      title={props.title}
      header={<PageHeader title={props.title} />}
      headerTitle={
        <Text style={{ fontSize: 17, fontWeight: 600, color: color.fg() }}>{props.title}</Text>
      }
      headerRight={props.headerRight}
      headerVisible={props.headerVisible}
      headerStyle={{
        backgroundColor: color.bg(),
        color: color.fg(),
        tintColor: color.primary(),
      }}
      statusBar={props.statusBarHidden === true ? { hidden: true } : undefined}
      style={screen()}
    >
      {props.children}
    </NavPage>
  );
}
