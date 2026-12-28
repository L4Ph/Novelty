import { Text, View, type JSX, type StyleProp, type ViewStyle } from "nsh";
import {
  ContextMenu,
  Menu as BaseMenu,
  MenuItem as BaseMenuItem,
  MenuSeparator as BaseMenuSeparator,
} from "nsh/base";
import { Icon, type IconName } from "./Icon";
import { color, flex1, menuItem, popupSurface, row, space, type } from "./theme";

export interface MenuPopupProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: JSX.Element;
  children?: JSX.Element;
  accessibilityLabel?: string;
  presentation?: "auto" | "popover" | "sheet";
  style?: StyleProp<ViewStyle>;
}

/** App menu: base Menu with the shared popup surface and overlay scrim. */
export function MenuPopup(props: MenuPopupProps) {
  return (
    <BaseMenu
      open={props.open}
      onOpenChange={({ open }) => props.onOpenChange(open)}
      presentation={props.presentation}
      popupStyle={popupSurface()}
      backdropStyle={{ backgroundColor: color.overlay() }}
      trigger={props.trigger}
    >
      {props.children}
    </BaseMenu>
  );
}

/** A row whose menu a held finger opens. */
export function HoldMenu(props: { trigger: JSX.Element; children?: JSX.Element }) {
  return (
    <ContextMenu
      popupStyle={popupSurface()}
      backdropStyle={{ backgroundColor: color.overlay() }}
      trigger={props.trigger}
    >
      {props.children}
    </ContextMenu>
  );
}

/** A menu row with the app's text, optional icon and destructive tone. */
export function AppMenuItem(props: {
  label: string;
  onSelect: () => void;
  icon?: IconName;
  destructive?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const fg = () => (props.destructive === true ? color.destructive() : color.fg());
  return (
    <BaseMenuItem
      onSelect={props.onSelect}
      disabled={props.disabled === true}
      destructive={props.destructive === true}
      accessibilityLabel={props.label}
      testID={props.testID}
      style={{ ...menuItem(), gap: space.sm }}
      hoverStyle={{ backgroundColor: color.rowHover() }}
      focusStyle={{ backgroundColor: color.rowHover() }}
      activeStyle={{ backgroundColor: color.rowPressed() }}
      disabledStyle={{ opacity: 0.4 }}
    >
      <>
        {props.icon ? (
          <Icon
            name={props.icon}
            size="sm"
            tone={props.destructive === true ? "destructive" : "default"}
          />
        ) : null}
        <Text style={{ ...type.body, ...flex1, color: fg() }}>{props.label}</Text>
      </>
    </BaseMenuItem>
  );
}

/** A hairline between menu item groups. */
export function AppMenuSeparator() {
  return (
    <BaseMenuSeparator
      style={{ marginVertical: space.xs, height: 1, backgroundColor: color.border() }}
    />
  );
}

/** Row layout helper for menu trigger wrappers. */
export function MenuTriggerRow(props: { children?: JSX.Element }) {
  return <View style={{ ...row, paddingRight: space.sm }}>{props.children}</View>;
}
