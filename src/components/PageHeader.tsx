import { View, type JSX, type ViewStyle } from "nsh";
import { ArrowLeft } from "nsh-icon-phosphor";
import { IconButton } from "../ui/Button";
import { Txt } from "../ui/Txt";
import { nav } from "../store";
import { color, divider, flex1, row, space } from "../ui/theme";

const styles = {
  bar: (): ViewStyle => ({
    ...row,
    ...divider(),
    minHeight: 56,
    paddingHorizontal: space.sm,
    backgroundColor: color.bg(),
  }),
  tab: { ...row, minHeight: 56, paddingHorizontal: space.page } as ViewStyle,
};

/** The header of desktops and the web, and of the reader (mobile uses the system header elsewhere). */
export function PageHeader(props: { title: string; headerRight?: JSX.Element }) {
  return (
    <View style={styles.bar()}>
      {nav.routes().length > 1 ? (
        <IconButton icon={ArrowLeft} label="戻る" onPress={() => nav.pop()} />
      ) : null}
      <Txt kind="title" role="header" accessibilityLevel={1} lines={1} style={flex1}>
        {props.title}
      </Txt>
      {props.headerRight}
    </View>
  );
}

/** A tab's name; the home page has no system header. */
export function TabHeader(props: { title: string }) {
  return (
    <View style={styles.tab}>
      <Txt kind="title" role="header" accessibilityLevel={1}>
        {props.title}
      </Txt>
    </View>
  );
}
