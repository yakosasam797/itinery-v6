import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AlertDialog } from "radix-ui";
import { Button } from "../../primitives";
import { cx } from "../../utils/cx";
import { useReturnFocus } from "../shared/focus";

export type ConfirmDialogTone = "danger" | "primary";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A question or outcome: "Delete Trailmakers Experiences?" */
  title: string;
  /** Consequence in one or two sentences: what happens and whether it can be undone. */
  description?: ReactNode;
  /** Verb naming the action: "Delete vendor" — never "OK" / "Yes". */
  confirmLabel: string;
  cancelLabel?: string;
  /** danger = red confirm (destructive / irreversible); primary = teal confirm. */
  tone?: ConfirmDialogTone;
  /**
   * Runs on confirm. If it returns a promise the confirm button shows a spinner, the
   * dialog cannot be dismissed, and it closes only after the promise resolves.
   * Return (or resolve) `false` to keep the dialog open without an error, e.g. when a reason field
   * inside `children` fails validation. If it rejects, the dialog stays open too (report the failure
   * from onConfirm, e.g. with a danger toast).
   */
  onConfirm: () => void | boolean | Promise<void | boolean>;
  /** Override close focus for transient openers such as a selected menu item; preventDefault when handled. */
  onCloseAutoFocus?: (event: Event) => void;
  /** Optional extra content under the description (e.g. a reason field). */
  children?: ReactNode;
  className?: string;
}

/** Small alert dialog (Modal sm anatomy) that asks the user to confirm one action. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onCloseAutoFocus,
  children,
  className,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const pendingControl = useRef<Element | null>(null);
  const returnFocus = useReturnFocus(open);

  useLayoutEffect(() => {
    if (!pending) {
      pendingControl.current = null;
      return;
    }
    const active = document.activeElement;
    const content = contentRef.current;
    // Disabling the focused action can blur it to BODY. Keep focus in the pending alert,
    // while respecting a deliberate destination chosen by the confirmation callback.
    if (pendingControl.current && content?.isConnected &&
      (active === document.body || (active === pendingControl.current && active.matches(":disabled")))) {
      content.focus();
    }
  }, [pending]);

  const handleOpenChange = (next: boolean) => {
    if (pending && !next) return;
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    const active = document.activeElement;
    const control = contentRef.current?.contains(active) ? active : null;
    try {
      const result = onConfirm();
      if (result && typeof result === "object" && typeof result.then === "function") {
        pendingControl.current = control;
        setPending(true);
        const resolved = await result;
        if (resolved !== false) onOpenChange(false);
        return;
      }
      // `false` = stay open on purpose (validation); anything else closes.
      if (result !== false) onOpenChange(false);
    } catch (error) {
      // Stay open so the user can retry; onConfirm should surface the failure (e.g. a danger toast).
      console.error(error);
    } finally {
      setPending(false);
    }
  };

  const hasBody = description != null || children != null;

  return (
    <AlertDialog.Root open={open} onOpenChange={handleOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="pt-modal-overlay" onPointerDown={(event) => {
          // A blocked backdrop action must not blur the focused pending alert.
          if (pending && event.target === event.currentTarget) event.preventDefault();
        }}>
          <AlertDialog.Content
            ref={contentRef}
            className={cx("pt-modal", "pt-modal--sm", "pt-confirm", className)}
            onCloseAutoFocus={(event) => {
              onCloseAutoFocus?.(event);
              if (!event.defaultPrevented) returnFocus(event);
            }}
            onEscapeKeyDown={(event) => {
              if (pending) event.preventDefault();
            }}
          >
            <header className="pt-overlay-head">
              <AlertDialog.Title className="pt-overlay-head__title">{title}</AlertDialog.Title>
            </header>
            {hasBody && (
              <div className="pt-overlay-body pt-confirm__body">
                {description != null && (
                  <AlertDialog.Description className="pt-confirm__message">{description}</AlertDialog.Description>
                )}
                {children}
              </div>
            )}
            <footer className="pt-overlay-foot">
              <AlertDialog.Cancel asChild>
                <Button variant="secondary" disabled={pending}>
                  {cancelLabel}
                </Button>
              </AlertDialog.Cancel>
              <Button variant={tone === "danger" ? "danger" : "primary"} loading={pending} onClick={handleConfirm}>
                {confirmLabel}
              </Button>
            </footer>
          </AlertDialog.Content>
        </AlertDialog.Overlay>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
