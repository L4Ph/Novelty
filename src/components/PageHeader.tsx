import { Text, View } from "nsh";
import { IconButton } from "../ui/Button";
import { nav } from "../store";
import { color, divider, flex1, row } from "../ui/theme";

/** Header slot shown on the desktops and the web (mobile uses the system header). */
export function PageHeader(props: { title: string }) {
  return (
    <View
      style={{
        ...row,
        height: 56,
        gap: 4,
        paddingHorizontal: 8,
        backgroundColor: color.bg(),
        ...divider(),
      }}
    >
      {nav.routes().length > 1 ? (
        <IconButton icon="arrow-left" label="戻る" onPress={() => nav.pop()} />
      ) : null}
      <Text
        style={{ ...flex1, fontSize: 18, fontWeight: 600, color: color.fg(), numberOfLines: 1 }}
      >
        {props.title}
      </Text>
    </View>
  );
}
