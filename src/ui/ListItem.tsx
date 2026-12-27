import { Text, View, type JSX } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import {
  color,
  divider,
  flex1,
  focusRing,
  row,
  space,
  touchTarget,
  type,
} from "./theme";

export interface ListItemProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  trailing?: JSX.Element;
  showChevron?: boolean;
  external?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

/** A tappable row with optional leading icon, subtitle and trailing slot. */
export function ListItem(props: ListItemProps) {
  const chevron = props.showChevron ?? props.trailing === undefined;
  const minHeight = props.subtitle ? 64 : Math.max(56, touchTarget);
  return (
    <View style={[{ backgroundColor: color.bg() }, divider()]}>
      <BaseButton
        onPress={props.onPress}
        disabled={props.disabled === true}
        role={props.external === true ? "link" : undefined}
        accessibilityLabel={props.accessibilityLabel}
        accessibilityHint={props.accessibilityHint}
        testID={props.testID}
        style={{
          ...row,
          ...flex1,
          minHeight,
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.sm,
          transitionProperty: "background-color, transform",
          transitionDuration: 120,
        }}
        hoverStyle={{ backgroundColor: color.rowHover() }}
        activeStyle={{ backgroundColor: color.rowPressed(), scale: 0.99 }}
        focusVisibleStyle={focusRing()}
        disabledStyle={{ opacity: 0.4 }}
      >
        <>
          {props.icon ? <Icon name={props.icon} size="md" tone="muted" /> : null}
          <View style={{ ...flex1, gap: 2 }}>
            <Text style={{ ...type.body, color: color.fg() }}>{props.title}</Text>
            {props.subtitle ? (
              <Text style={{ ...type.footnote, color: color.mutedFg() }}>{props.subtitle}</Text>
            ) : null}
          </View>
          {props.trailing ??
            (chevron && props.disabled !== true ? (
              <Icon
                name={props.external === true ? "external-link" : "chevron-right"}
                size="sm"
                tone="muted"
              />
            ) : null)}
        </>
      </BaseButton>
    </View>
  );
}

/** Backwards-compatible alias used by older imports during the rewrite. */
export const LinkRow = ListItem;
