import { cleanup, signal, View, type ViewStyle } from "nsh";
import { ProgressBar } from "./ProgressBar";
import { Txt } from "./Txt";
import { center, space } from "./theme";

const styles = {
  root: (shown: boolean): ViewStyle => ({
    ...center,
    opacity: shown ? 1 : 0,
    gap: space.md,
    padding: space.xl,
  }),
};

/** What is stored loads while its page still comes in, so it waits that long to show. */
export function Loading(props: { label?: string }) {
  const label = () => props.label ?? "読み込み中…";
  const late = signal(false);
  const timer = setTimeout(() => late.set(true), 400);
  cleanup(() => clearTimeout(timer));
  return (
    <View style={styles.root(late())}>
      <ProgressBar label={label()} width={160} />
      <Txt kind="small" tone="muted" role="status" accessibilityLiveRegion="polite">
        {label()}
      </Txt>
    </View>
  );
}
