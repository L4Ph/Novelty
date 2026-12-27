import { Text, View } from "nsh";
import { Icon, type IconName } from "./Icon";
import { center, color, col } from "./theme";

/** Empty state with icon, title and optional description. */
export function EmptyState(props: { icon: IconName; title: string; description?: string }) {
  return (
    <View style={{ flex: 1, ...col, ...center, gap: 12, paddingHorizontal: 24, paddingVertical: 40 }}>
      <View
        style={{
          width: 56,
          height: 56,
          ...center,
          borderRadius: 28,
          backgroundColor: color.muted(),
        }}
      >
        <Icon name={props.icon} size="lg" color={color.mutedFg()} />
      </View>
      <Text style={{ textAlign: "center", fontSize: 16, fontWeight: 600, color: color.fg() }}>
        {props.title}
      </Text>
      {props.description ? (
        <Text style={{ textAlign: "center", fontSize: 14, color: color.mutedFg() }}>
          {props.description}
        </Text>
      ) : null}
    </View>
  );
}
