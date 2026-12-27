import { Overlay, reduceMotion, Text } from "nsh";
import { Toast, ToastStack } from "nsh/base";
import { color, motion, radius, row, shadow, space, type } from "./theme";
import { dismissToast, setToastPaused, type ToastEntry } from "../store/toasts";

/** Renders the app's toast stack over everything else. */
export function ToastViewport(props: { entries: ToastEntry[] }) {
  return (
    <Overlay
      style={{
        pointerEvents: "box-none",
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: "center",
        paddingHorizontal: space.lg,
        paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)",
      }}
    >
      <ToastStack
        placement="bottomCenter"
        style={{ width: "100%", maxWidth: 480 }}
        onExpandedChange={({ expanded }) => setToastPaused(expanded)}
      >
        <Each of={props.entries}>
          {(entry: () => ToastEntry) => (
            <Toast
              transitionStatus={entry().status}
              role={entry().tone === "error" ? "alert" : "status"}
              accessibilityLabel={entry().message}
              onDismissRequest={() => dismissToast(entry().id)}
              style={{
                ...row,
                gap: space.sm,
                borderRadius: radius.lg(),
                borderWidth: 1,
                borderColor: color.border(),
                backgroundColor: color.popover(),
                boxShadow: shadow.popover(),
                paddingHorizontal: space.lg,
                paddingVertical: space.md,
                opacity: entry().status === "present" ? 1 : 0,
                translate: entry().status === "present" ? [0, 0] : [0, 8],
                transitionProperty: "opacity, translate",
                transitionDuration: reduceMotion() ? 0 : motion.fast,
                transitionTimingFunction: motion.easeOut,
              }}
            >
              <Text
                style={{
                  ...type.body,
                  color: entry().tone === "error" ? color.destructive() : color.popoverFg(),
                }}
              >
                {entry().message}
              </Text>
            </Toast>
          )}
        </Each>
      </ToastStack>
    </Overlay>
  );
}
