import { View, type JSX, type ViewStyle } from "nsh";
import { Sheet as BaseSheet } from "nsh/base";
import { X } from "nsh-icon-phosphor";
import { IconButton } from "./Button";
import { Txt } from "./Txt";
import { bottomPopup, center, color, flex1, radius, row, scrim, space } from "./theme";

const styles = {
  panel: (): ViewStyle => ({ ...bottomPopup(), maxHeight: "90%" }),
  grabber: { ...center, height: space.xl } as ViewStyle,
  handle: (): ViewStyle => ({
    width: 36,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: color.mutedFg(),
  }),
  head: { ...row, paddingLeft: space.page, paddingRight: space.sm } as ViewStyle,
  footer: (): ViewStyle => ({
    paddingHorizontal: space.page,
    paddingTop: space.md,
    paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)",
    backgroundColor: color.bg(),
  }),
};

/** What opens from the bottom: named, no taller than it needs, and gone with a swipe down. */
export function Sheet(props: {
  title: string;
  open: boolean;
  onClose: () => void;
  /** Rests at half the screen first; a drag up shows the rest. */
  half?: boolean;
  /** Stays below what scrolls. */
  footer?: JSX.Element;
  children?: JSX.Element;
}) {
  return (
    <BaseSheet
      open={props.open}
      onOpenChange={({ open }) => {
        if (!open) props.onClose();
      }}
      closeOnSwipe
      detents={props.half === true ? ["medium", "large"] : undefined}
      footer={props.footer}
      footerStyle={styles.footer()}
      grabber
      grabberStyle={styles.grabber}
      grabberContent={<View style={styles.handle()} />}
      grabberAccessibilityLabel={`${props.title}の高さ`}
      accessibilityLabel={props.title}
      backdropStyle={{ backgroundColor: scrim }}
      popupStyle={styles.panel()}
    >
      <>
        <View style={styles.head}>
          <Txt kind="title" role="header" accessibilityLevel={2} style={flex1}>
            {props.title}
          </Txt>
          <IconButton icon={X} label="閉じる" onPress={props.onClose} />
        </View>
        {props.children}
      </>
    </BaseSheet>
  );
}
