import { useRef, useState } from "react";
import type { FormEvent, HTMLAttributes, ReactNode } from "react";
import { Dialog } from "radix-ui";
import { HeadingLevelProvider, IconButton } from "../../primitives";
import { cx } from "../../utils/cx";
import { composeEscapeKeyDown, focusFirstField, useReturnFocus } from "../shared/focus";
import { OverlayForm } from "../shared/OverlayForm";

/** sm 480px · md 640px. */
export type SheetSize = "sm" | "md";

export interface SheetProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children" | "onSubmit"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sheet title (Onest), e.g. "New rate card". */
  title: string;
  description?: string;
  size?: SheetSize;
  children: ReactNode;
  /** Actions, right aligned: Cancel (secondary) then the primary action. */
  footer?: ReactNode;
  /**
   * Makes the sheet a form: body + footer are wrapped in `<form noValidate>`, so Enter in a
   * field and a footer `<Button type="submit">` both call this. The default (page navigation)
   * is already prevented and the event does not bubble to forms outside the portal.
   */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /**
   * true while the form is saving: Escape, an outside click and the close button cannot dismiss it
   * (the close button is disabled and the dialog is aria-busy). Pair with a footer `<Button loading>`.
   */
  busy?: boolean;
}

/**
 * Full-height side panel from the right edge. Same anatomy as Modal
 * (header · scrolling body · footer); use it for list-context create/edit with 5–15 fields.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  size = "sm",
  children,
  footer,
  onSubmit,
  busy = false,
  className,
  ...rest
}: SheetProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const returnFocus = useReturnFocus(open);
  // busy: nothing may close the dialog (Escape, outside click, close button) until saving settles.
  const handleOpenChange = (next: boolean) => {
    if (busy && !next) return;
    onOpenChange(next);
  };
  const [body, setBody] = useState<HTMLDivElement | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="pt-sheet-overlay" />
        <Dialog.Content
          ref={contentRef}
          className={cx("pt-sheet", `pt-sheet--${size}`, className)}
          onOpenAutoFocus={(event) => focusFirstField(event, body, contentRef.current)}
          onCloseAutoFocus={returnFocus}
          // Escape in a non-empty search field clears it before the sheet closes.
          onEscapeKeyDown={composeEscapeKeyDown((event) => {
            if (busy) event.preventDefault();
          })}
          // While busy, clicks outside do not dismiss (mirrors ConfirmDialog's pending state).
          onPointerDownOutside={(event) => {
            if (busy) event.preventDefault();
          }}
          aria-busy={busy || undefined}
          {...rest}
        >
          <header className="pt-overlay-head">
            <div className="pt-overlay-head__copy">
              <Dialog.Title className="pt-overlay-head__title">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="pt-overlay-head__description">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <IconButton icon="x" label="Close" size="md" tooltip={false} disabled={busy} />
            </Dialog.Close>
          </header>
          <OverlayForm onSubmit={onSubmit}>
            <div ref={setBody} className="pt-overlay-body pt-sheet__body">
              {/* The sheet title is the h2, so FormSection titles inside are h3. */}
              <HeadingLevelProvider level={3}>{children}</HeadingLevelProvider>
            </div>
            {footer && <footer className="pt-overlay-foot">{footer}</footer>}
          </OverlayForm>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
