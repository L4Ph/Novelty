import type { JSX, ViewStyle } from "nsh";
import { ContextMenu, MenuItem as BaseMenuItem } from "nsh/base";
import { Icon } from "nsh-icon";
import { Txt } from "./Txt";
import {
  bottomPopup,
  pressed,
  radius,
  row,
  scrim,
  space,
  touchTarget,
  iconSize,
  tint,
} from "./theme";

const styles = {
  popup: (): ViewStyle => ({
    ...bottomPopup(),
    padding: space.xs,
    paddingBottom: "calc(4px + env(safe-area-inset-bottom))",
  }),
  item: {
    ...row,
    gap: space.md,
    minHeight: touchTarget,
    borderRadius: radius.control,
    paddingHorizontal: space.lg,
  } as ViewStyle,
};

/** A row whose menu a held finger opens. */
export function HoldMenu(props: { trigger: JSX.Element; children?: JSX.Element }) {
  return (
    <ContextMenu
      popupStyle={styles.popup()}
      backdropStyle={{ backgroundColor: scrim }}
      trigger={props.trigger}
    >
      {props.children}
    </ContextMenu>
  );
}

export function MenuItem(props: {
  label: string;
  onSelect: () => void;
  icon?: string;
  destructive?: boolean;
}) {
  const tone = () => (props.destructive === true ? "destructive" : "default");
  return (
    <BaseMenuItem
      onSelect={props.onSelect}
      destructive={props.destructive === true}
      accessibilityLabel={props.label}
      style={styles.item}
      focusStyle={pressed()}
      activeStyle={pressed()}
    >
      <>
        {props.icon ? <Icon icon={props.icon} size={iconSize.md} style={tint(tone())} /> : null}
        <Txt tone={tone()}>{props.label}</Txt>
      </>
    </BaseMenuItem>
  );
}
