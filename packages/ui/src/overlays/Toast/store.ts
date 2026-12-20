/* Tiny module-level toast store (no dependencies). `toast()` works before or without a mounted Toaster. */

export type ToastTone = "success" | "info" | "warning" | "danger";

export interface ToastInput {
  /** Outcome in a few words: "Vendor saved". */
  title: string;
  description?: string;
  /** Default "info". Use "success" for completed actions, "danger" for failures. */
  tone?: ToastTone;
  /** One follow-up action, e.g. { label: "Undo", onClick }. */
  action?: { label: string; onClick: () => void };
}

export interface ToastRecord extends ToastInput {
  id: string;
  tone: ToastTone;
}

/** Oldest toasts beyond this are dropped. */
const MAX_TOASTS = 4;

let records: readonly ToastRecord[] = [];
let sequence = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Shows a toast in the mounted `<Toaster />` (bottom-right). Auto-dismisses after 5s; hover pauses. */
export function toast(input: ToastInput): void {
  sequence += 1;
  records = [...records, { ...input, tone: input.tone ?? "info", id: `pt-toast-${sequence}` }].slice(-MAX_TOASTS);
  emit();
}

export function dismissToast(id: string): void {
  const next = records.filter((record) => record.id !== id);
  if (next.length === records.length) return;
  records = next;
  emit();
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts(): readonly ToastRecord[] {
  return records;
}

/** Test helper: clears all toasts. Not exported from the package. */
export function resetToasts(): void {
  records = [];
  emit();
}
