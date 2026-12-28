import { Text, View, type JSX } from "nsh";
import { Sheet as BaseSheet } from "nsh/base";
import { IconButton } from "./Button";
import { center, color, finish, flex1, radius, row, space, type } from "./theme";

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
      footerStyle={{
        paddingHorizontal: space.page,
        paddingTop: space.md,
        paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)",
        backgroundColor: color.popover(),
      }}
      grabber
      grabberStyle={{ ...center, height: space.xl }}
      grabberContent={
        <View
          style={{
            width: 36,
            height: 4,
            borderRadius: radius.full(),
            backgroundColor: color.off(),
          }}
        />
      }
      grabberAccessibilityLabel={`${props.title}の高さ`}
      accessibilityLabel={props.title}
      backdropStyle={{ backgroundColor: color.overlay() }}
      popupStyle={{
        ...finish.popup(),
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderBottomWidth: 0,
        maxHeight: "90%",
      }}
    >
      <>
        <View style={{ ...row, paddingLeft: space.page, paddingRight: space.sm }}>
          <Text
            role="header"
            accessibilityLevel={2}
            style={{ ...type.title, ...flex1, color: color.popoverFg() }}
          >
            {props.title}
          </Text>
          <IconButton icon="x" label="閉じる" onPress={props.onClose} />
        </View>
        {props.children}
      </>
    </BaseSheet>
  );
}
