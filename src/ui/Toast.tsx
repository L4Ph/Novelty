import { Overlay, reduceMotion, type ViewStyle } from "nsh";
import { Toast, ToastStack } from "nsh/base";
import { Txt } from "./Txt";
import { motion, popup, space } from "./theme";
import { dismissToast, setToastPaused, type ToastEntry } from "../store/toasts";

const styles = {
  /** Out of the way of the tabs, where there are some. */
  root: (above: number): ViewStyle => ({
    pointerEvents: "box-none",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    paddingHorizontal: space.page,
    paddingBottom: `calc(env(safe-area-inset-bottom) + ${space.lg + above}px)`,
  }),
  stack: { width: "100%", maxWidth: 480 } as ViewStyle,
  toast: (here: boolean): ViewStyle => ({
    ...popup(),
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    opacity: here ? 1 : 0,
    translate: [0, here ? 0 : 8],
    transitionProperty: "opacity, transform",
    transitionDuration: reduceMotion() ? 0 : motion.fast,
    transitionTimingFunction: motion.easeOut,
  }),
};

/** Renders the app's toast stack over everything else. */
export function ToastViewport(props: {
  entries: ToastEntry[];
  /** What stands at the bottom of the screen, over the safe area. */
  above: number;
}) {
  return (
    <Overlay style={styles.root(props.above)}>
      <ToastStack
        placement="bottomCenter"
        style={styles.stack}
        onExpandedChange={({ expanded }) => setToastPaused(expanded)}
      >
        <Each of={props.entries}>
          {(entry: () => ToastEntry) => (
            <Toast
              transitionStatus={entry().status}
              role={entry().tone === "error" ? "alert" : "status"}
              accessibilityLabel={entry().message}
              onDismissRequest={() => dismissToast(entry().id)}
              style={styles.toast(entry().status === "present")}
            >
              <Txt tone={entry().tone === "error" ? "destructive" : "default"}>
                {entry().message}
              </Txt>
            </Toast>
          )}
        </Each>
      </ToastStack>
    </Overlay>
  );
}
