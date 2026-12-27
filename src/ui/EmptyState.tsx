import { Text, View, type JSX } from "nsh";
import { Icon, type IconName } from "./Icon";
import { center, color, col, flex1, radius, space, type } from "./theme";

/** Empty state with icon, title, optional description and action. */
export function EmptyState(props: {
  icon: IconName;
  title: string;
  description?: string;
  action?: JSX.Element;
}) {
  return (
    <View
      style={{
        ...flex1,
        ...col,
        ...center,
        gap: space.md,
        paddingHorizontal: space.xl,
        paddingVertical: space.xxl,
      }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          ...center,
          borderRadius: radius.full(),
          backgroundColor: color.muted(),
        }}
      >
        <Icon name={props.icon} size="lg" tone="muted" />
      </View>
      <Text style={{ ...type.callout, fontWeight: 600, textAlign: "center", color: color.fg() }}>
        {props.title}
      </Text>
      {props.description ? (
        <Text style={{ ...type.body, textAlign: "center", color: color.mutedFg() }}>
          {props.description}
        </Text>
      ) : null}
      {props.action ? <View style={{ marginTop: space.sm }}>{props.action}</View> : null}
    </View>
  );
}
