import { View, type JSX, type ViewStyle } from "nsh";
import { Icon, type IconName } from "./Icon";
import { Txt } from "./Txt";
import { center, flex1, space } from "./theme";

const styles = {
  root: { ...flex1, ...center, gap: space.md, padding: space.xxl } as ViewStyle,
};

export function EmptyState(props: {
  icon: IconName;
  title: string;
  description?: string;
  action?: JSX.Element;
}) {
  return (
    <View style={styles.root}>
      <Icon name={props.icon} tone="muted" />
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
