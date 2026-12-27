import { Text, View, type JSX } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import { color, divider, flex1, focusRing, row, rowPress } from "./theme";

/** A tappable settings / navigation row with optional leading icon. */
export function LinkRow(props: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  trailing?: JSX.Element;
}) {
  return (
    <View style={[{ ...row, backgroundColor: color.bg() }, divider()]}>
      <BaseButton
        onPress={props.onPress}
        disabled={props.disabled === true}
        style={{
          ...row,
          ...flex1,
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
        activeStyle={rowPress()}
        hoverStyle={rowPress()}
        focusVisibleStyle={focusRing()}
        disabledStyle={{ opacity: 0.4 }}
      >
        <>
          {props.icon ? <Icon name={props.icon} color={color.mutedFg()} /> : null}
          <View style={{ ...flex1, flexDirection: "column", gap: 2 }}>
            <Text style={{ fontSize: 16, color: color.fg() }}>{props.title}</Text>
            {props.subtitle ? (
              <Text style={{ fontSize: 12, color: color.mutedFg() }}>{props.subtitle}</Text>
            ) : null}
          </View>
          {props.trailing ?? <Icon name="chevron-right" size="sm" color={color.mutedFg()} />}
        </>
      </BaseButton>
    </View>
  );
}

/** Section title for grouped rows. */
export function SectionHeader(props: { title: string }) {
  return (
    <Text
      role="header"
      style={{
        paddingHorizontal: 16,
        paddingBottom: 4,
        paddingTop: 20,
        fontSize: 12,
        fontWeight: 700,
        letterSpacing: 0.4,
        color: color.mutedFg(),
      }}
    >
      {props.title}
    </Text>
  );
}
