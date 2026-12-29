import { Clipboard, Scroll, signal, View, type ViewStyle } from "nsh";
import { Dialog as BaseDialog } from "nsh/base";
import { Button, type ButtonVariant } from "./Button";
import { Loading } from "./Loading";
import { Txt } from "./Txt";
import { popup, row, scrim, space } from "./theme";

const styles = {
  panel: (): ViewStyle => ({
    ...popup(),
    margin: "auto",
    width: "88%",
    maxWidth: 400,
    maxHeight: "80%",
    gap: space.md,
    padding: space.xl,
  }),
  text: { flexShrink: 1 } as ViewStyle,
  actions: {
    ...row,
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.sm,
    paddingTop: space.sm,
  } as ViewStyle,
};

interface Question {
  title: string;
  description: string;
  /** The last is the main one, at the right. */
  actions: { id: string; label: string; variant: ButtonVariant }[];
}

const question = signal<Question | null>(null);
const open = signal(false);
let answer: (id: string | null) => void = () => undefined;

/** Resolves with the action pressed, or null when it is left without one. */
function ask(next: Question): Promise<string | null> {
  answer(null);
  question.set(next);
  open.set(true);
  return new Promise((resolve) => {
    answer = resolve;
  });
}

function close(id: string | null): void {
  open.set(false);
  answer(id);
}

/** Where every question of the app is asked: the same on each platform. */
export function DialogHost() {
  return (
    <BaseDialog
      open={open()}
      onOpenChange={(e) => {
        if (!e.open) close(null);
      }}
      animation="fade"
      role="alertdialog"
      accessibilityLabel={question()?.title ?? ""}
      accessibilityDescription={question()?.description}
      backdropStyle={{ backgroundColor: scrim }}
      style={styles.panel()}
    >
      <Txt kind="title" role="header" accessibilityLevel={2}>
        {question()?.title ?? ""}
      </Txt>
      <Scroll style={styles.text}>
        <Txt>{question()?.description ?? ""}</Txt>
      </Scroll>
      <View style={styles.actions}>
        {(question()?.actions ?? []).map((action) => (
          <Button label={action.label} variant={action.variant} onPress={() => close(action.id)} />
        ))}
      </View>
    </BaseDialog>
  );
}

/** Resolves true when confirmed. */
export const confirmAction = async (options: {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
}): Promise<boolean> =>
  (await ask({
    title: options.title,
    description: options.description,
    actions: [
      { id: "cancel", label: "キャンセル", variant: "text" },
      {
        id: "confirm",
        label: options.confirmLabel,
        variant: options.destructive === true ? "destructive" : "primary",
      },
    ],
  })) === "confirm";

export async function showAlert(title: string, description: string): Promise<void> {
  await ask({ title, description, actions: [{ id: "ok", label: "OK", variant: "primary" }] });
}

/** What failed, with the detail to copy for a report. */
export async function showError(error: {
  title: string;
  message: string;
  detail?: string;
}): Promise<void> {
  const { title, message, detail } = error;
  const pressed = await ask({
    title,
    description: detail ? `${message}\n\n${detail.slice(0, 800)}` : message,
    actions: [
      ...(detail ? [{ id: "copy", label: "詳細をコピー", variant: "text" as const }] : []),
      { id: "ok", label: "OK", variant: "primary" },
    ],
  });
  if (pressed !== "copy" || !detail) return;
  try {
    await Clipboard.writeText(detail);
  } catch {
    // Copying is best effort; the dialog already showed the detail.
  }
}

/** Covers the app while its data must not change. */
export function BlockingDialog(props: { label: string | null }) {
  return (
    <BaseDialog
      open={props.label !== null}
      animation="fade"
      role="dialog"
      accessibilityLabel={props.label ?? "処理中"}
      closeOnEscape={false}
      closeOnBackdropPress={false}
      closeOnSwipe={false}
      backdropStyle={{ backgroundColor: scrim }}
      style={styles.panel()}
    >
      <Loading label={props.label ?? "処理中"} />
      <Txt kind="small" tone="muted" role="status" style={{ textAlign: "center" }}>
        時間がかかる場合がありますが、画面を閉じずにお待ちください。
      </Txt>
    </BaseDialog>
  );
}
