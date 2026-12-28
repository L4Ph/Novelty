import { AlertDialog as BaseAlertDialog, Dialog as BaseDialog } from "nsh/base";
import { Clipboard, type ViewStyle } from "nsh";
import type { AppError } from "../data/errors";
import { Loading } from "./Loading";
import { Txt } from "./Txt";
import { popup, scrim, space } from "./theme";

const styles = {
  blocking: (): ViewStyle => ({
    ...popup(),
    alignItems: "center",
    maxWidth: 320,
    padding: space.xl,
  }),
};

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  presentation?: "alert" | "actionSheet";
}

/** Shows a system confirmation dialog; resolves true when confirmed. */
export async function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const result = await BaseAlertDialog.show({
    title: options.title,
    description: options.description,
    presentation: options.presentation,
    actions: [
      { label: options.cancelLabel ?? "キャンセル", role: "cancel", id: "cancel" },
      {
        label: options.confirmLabel,
        role: options.destructive === true ? "destructive" : "default",
        id: "confirm",
      },
    ],
  });
  return result.action === "confirm";
}

/** Shows a system alert with an OK action. */
export async function showAlert(title: string, description: string): Promise<void> {
  await BaseAlertDialog.show({
    title,
    description,
    actions: [{ label: "OK", role: "cancel", id: "ok" }],
  });
}

/** Shows an error dialog: summary, detail and a copy action. */
export async function showError(error: AppError): Promise<void> {
  const description = error.detail
    ? `${error.message}\n\n${error.detail.slice(0, 800)}`
    : error.message;
  const result = await BaseAlertDialog.show({
    title: error.title,
    description,
    actions: [
      ...(error.detail ? [{ label: "詳細をコピー", id: "copy" as const }] : []),
      { label: "OK", role: "cancel" as const, id: "ok" },
    ],
  });
  if (result.action === "copy" && error.detail) {
    try {
      await Clipboard.writeText(error.detail);
    } catch {
      // Copy is best effort; the dialog already showed the detail.
    }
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
      style={styles.blocking()}
    >
      <Loading label={props.label ?? "処理中"} />
      <Txt kind="small" tone="muted" role="status" style={{ textAlign: "center" }}>
        時間がかかる場合がありますが、画面を閉じずにお待ちください。
      </Txt>
    </BaseDialog>
  );
}
