import type { Saving } from "novelty-works";
import { type Layout, ProgressBar, space, Txt, View } from "novelty-ui";

const stack = { gap: space.xs } satisfies Layout;

/** How much of a work is saved, and why it stopped if it did. */
export function SavingState(props: {
  of: Pick<Saving, "current" | "total" | "error"> | undefined;
}) {
  const total = () => props.of?.total ?? 0;
  const current = () => props.of?.current ?? 0;
  return (
    <View style={stack}>
      <Txt kind="small" tone="muted">
        {`${total()}話中${current()}話`}
      </Txt>
      <ProgressBar value={total() > 0 ? (current() / total()) * 100 : 0} label="保存の進行状況" />
      {props.of?.error ? (
        <Txt role="alert" accessibilityLiveRegion="assertive" kind="small" tone="destructive">
          {props.of?.error ?? ""}
        </Txt>
      ) : null}
    </View>
  );
}
