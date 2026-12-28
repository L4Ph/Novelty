import { View, type JSX, type ViewStyle } from "nsh";
import { Icon } from "nsh-icon";
import { Txt } from "./Txt";
import { center, flex1, space, iconSize, tint } from "./theme";

const styles = {
  root: { ...flex1, ...center, gap: space.md, padding: space.xxl } as ViewStyle,
};

export function EmptyState(props: {
  icon: string;
  title: string;
  description?: string;
  action?: JSX.Element;
}) {
  return (
    <View style={styles.root}>
      <Icon icon={props.icon} size={iconSize.md} style={tint("muted")} />
      <Txt weight={600} style={{ textAlign: "center" }}>
        {props.title}
      </Txt>
      {props.description ? (
        <Txt kind="small" tone="muted" style={{ textAlign: "center" }}>
          {props.description}
        </Txt>
      ) : null}
      {props.action}
    </View>
  );
}
