import { Text, View, type JSX } from "nsh";
import { IconButton } from "../ui/Button";
import { nav } from "../store";
import { color, divider, flex1, row, space, type } from "../ui/theme";

/** Header slot shown on desktops and the web (mobile uses the system header). */
export function PageHeader(props: { title: string; headerRight?: JSX.Element }) {
  return (
    <View
      style={{
        ...row,
        minHeight: 56,
        gap: space.xs,
        paddingHorizontal: space.sm,
        backgroundColor: color.bg(),
        ...divider(),
      }}
    >
      {nav.routes().length > 1 ? (
        <IconButton
          icon="arrow-left"
          label="戻る"
          iconTone="primary"
          onPress={() => nav.pop()}
        />
      ) : null}
      <Text
        role="header"
        accessibilityLevel={1}
        style={{ ...flex1, ...type.callout, fontWeight: 600, color: color.fg(), numberOfLines: 1 }}
      >
        {props.title}
      </Text>
      {props.headerRight}
    </View>
  );
}
