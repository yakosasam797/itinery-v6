import { useLayoutEffect, useRef } from "react";

const FIELD_SELECTOR = [
  "[autofocus]",
  'input:not([type="hidden"]):not([disabled]):not([readonly])',
  "select:not([disabled])",
  "textarea:not([disabled]):not([readonly])",
].join(", ");

/**
 * Radix `onOpenAutoFocus` handler: focus the first editable field inside `scope`;
 * if there is none, focus the dialog container itself instead of the close button
 * (so a freshly opened dialog does not show a focus ring on its close control).
 */
export function focusFirstField(event: Event, scope: HTMLElement | null, container: HTMLElement | null) {
  const field = scope?.querySelector<HTMLElement>(FIELD_SELECTOR);
  const target = field ?? container;
  if (!target) return;
  event.preventDefault();
  target.focus({ preventScroll: !field });
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

/**
 * Controlled dialogs usually have no Radix `Trigger`, so Radix cannot return focus on
 * close. Remember what had focus when `open` became true and restore it on close.
 * Use the returned handler as the Content's `onCloseAutoFocus`.
 */
export function useReturnFocus(open: boolean) {
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    // Layout effect: runs before Radix's FocusScope moves focus into the dialog.
    if (open && typeof document !== "undefined") {
      const active = document.activeElement;
      previous.current = active instanceof HTMLElement && active !== document.body ? active : null;
    }
  }, [open]);
  return (event: Event) => {
    const target = previous.current;
    if (target && target.isConnected) {
      event.preventDefault();
      target.focus({ preventScroll: true });
    }
  };
}

/**
 * Radix dismisses layers from a document-level *capture* listener, i.e. before the focused
 * field sees the key. A field that uses Escape itself (a non-empty search box clears first;
 * IME composition cancels) must keep it, so the dialog/popover only closes on the next press.
 * Fields can also opt in explicitly with `data-pt-owns-escape="true"` on themselves or an ancestor.
 */
export function fieldOwnsEscape(event: KeyboardEvent): boolean {
  if (event.isComposing) return true;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[data-pt-owns-escape="true"]')) return true;
  return target instanceof HTMLInputElement && target.type === "search" && target.value !== "";
}

/** `onEscapeKeyDown` for Dialog/Popover content: runs the consumer's handler, then keeps Escape in fields that own it. */
export function composeEscapeKeyDown(handler?: (event: KeyboardEvent) => void) {
  return (event: KeyboardEvent) => {
    handler?.(event);
    if (!event.defaultPrevented && fieldOwnsEscape(event)) event.preventDefault();
  };
}
