//! Toast queue with lifecycle driven by the app's interval.

import { signal } from "nsh";
import { ToastManager } from "nsh/base";

export type ToastTone = "info" | "error";

export interface ToastEntry {
  id: string;
  message: string;
  status: "starting" | "present" | "ending";
  tone: ToastTone;
}

const toastManager = new ToastManager();
let toastSeq = 0;
const toastVersion = signal(0);
const pausedState = signal(false);

/** Shows a transient message. Errors stay a bit longer and use the alert role. */
export function toast(message: string, tone: ToastTone = "info"): void {
  toastManager.push(
    `toast-${++toastSeq}`,
    { message, tone },
    { timeout: tone === "error" ? 4500 : 3200 },
  );
  toastVersion.update((v) => v + 1);
}

/** The toasts to render, oldest first. */
export function toastEntries(): ToastEntry[] {
  toastVersion();
  return toastManager.visible(4).map((entry) => {
    const value = entry.value as { message?: string; tone?: ToastTone } | null;
    return {
      id: entry.id,
      message: value?.message ?? "",
      status: entry.status as ToastEntry["status"],
      tone: value?.tone ?? "info",
    };
  });
}

/** Advances toast lifetimes; call on an interval while the app runs. */
export function advanceToasts(paused = pausedState()): void {
  const advance = toastManager.advance(paused);
  if (advance.changed) toastVersion.update((v) => v + 1);
}

/** Dismisses one toast immediately (swipe or escape). */
export function dismissToast(id: string): void {
  if (toastManager.dismiss(id)) toastVersion.update((v) => v + 1);
}

export function setToastPaused(paused: boolean): void {
  pausedState.set(paused);
}

export const toastPaused = (): boolean => pausedState();
