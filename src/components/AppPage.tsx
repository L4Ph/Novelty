import { reduceMotion, Text, type JSX } from "nsh";
import { NavPage } from "nsh/base";
import { PageHeader } from "./PageHeader";
import { color, screen, type } from "../ui/theme";

/** A NavPage with the app's header styling on every platform. */
export function AppPage(props: {
  title: string;
  children?: JSX.Element;
  headerVisible?: boolean;
  /** The header lies over the page instead of pushing it down. */
  headerOver?: boolean;
  headerRight?: JSX.Element;
  headerTitle?: JSX.Element;
  statusBarHidden?: boolean;
  /** The status bar lies on a dark face. */
  statusBarLight?: boolean;
  /** The view the page is named after moves in from the page below; the rest fades. */
  shared?: boolean;
  onTransitionStart?: (e: { closing: boolean }) => void;
  onGestureCancel?: () => void;
  /** False keeps the page when the user goes back, for `onBackPress` to answer. */
  popOnBack?: boolean;
  onBackPress?: () => void;
  onDismiss?: () => void;
}) {
  const animation = () => {
    if (reduceMotion()) return "none";
    return props.shared === true ? "shared" : "slide";
  };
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
      headerTransparent={props.headerOver}
      headerStyle={{
        backgroundColor: color.bg(),
        color: color.fg(),
        tintColor: color.primary(),
      }}
      statusBar={{
        // Unset, not false: a page put below the one in front would show it again.
        hidden: props.statusBarHidden === true ? true : undefined,
        foreground: props.statusBarLight === true ? "light" : "auto",
      }}
      animation={animation()}
      onTransitionStart={props.onTransitionStart}
      onGestureCancel={props.onGestureCancel}
      popOnBack={props.popOnBack}
      onBackPress={props.onBackPress}
      onDismiss={props.onDismiss}
      style={screen()}
    >
      {props.children}
    </NavPage>
  );
}
