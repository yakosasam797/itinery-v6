import { useEffect, useLayoutEffect, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Dialog, Portal } from "radix-ui";
import { cx } from "../../utils/cx";
import { composeEscapeKeyDown, fieldOwnsEscape, useReturnFocus } from "../shared/focus";

/** sm 430px (panels such as notifications) · md 480px. Full screen at 640px and below. */
export type DrawerSize = "sm" | "md";
export type DrawerMode = "modal" | "nonmodal";

export interface DrawerProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name of the dialog or side region (the drawer has no built-in header — the content draws its own). */
  label: string;
  size?: DrawerSize;
  /** Default modal preserves the scrim and focus trap; nonmodal lets members work beside it. */
  mode?: DrawerMode;
  /** Owns its layout entirely: header, scrolling region and footer (no padding is added). */
  children: ReactNode;
}

/** Right-edge notifications surface. Nonmodal mode stays a region even when full-screen on mobile. */
export function Drawer({ open, onOpenChange, label, size = "sm", mode = "modal", children, className, ...rest }: DrawerProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const returnFocus = useReturnFocus(open);
  if (mode === "nonmodal") {
    return open ? (
      <Portal.Root asChild>
        <NonmodalDrawer onOpenChange={onOpenChange} label={label} size={size} className={className} {...rest}>
          {children}
        </NonmodalDrawer>
      </Portal.Root>
    ) : null;
  }
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="pt-sheet-overlay" />
        <Dialog.Content
          ref={contentRef}
          aria-describedby={undefined}
          className={cx("pt-drawer", `pt-drawer--${size}`, className)}
          onOpenAutoFocus={(event) => {
            // Focus the panel itself so list keys (J/K…) work at once and no control shows a focus ring.
            event.preventDefault();
            contentRef.current?.focus();
          }}
          onCloseAutoFocus={returnFocus}
          onEscapeKeyDown={composeEscapeKeyDown()}
          {...rest}
        >
          <Dialog.Title className="pt-visually-hidden">{label}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function NonmodalDrawer({ onOpenChange, label, size, className, children, ...rest }: Omit<DrawerProps, "open" | "mode">) {
  const contentRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element | null>(null);
  useLayoutEffect(() => {
    openerRef.current = document.activeElement;
    contentRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => () => {
    // Restore after the DOM commit, so React cannot restore the page control that had focus on close.
    const opener = openerRef.current;
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      // Nested overlays and editable fields get first refusal; page focus may be outside this region.
      if (event.key !== "Escape" || event.defaultPrevented || fieldOwnsEscape(event)) return;
      event.preventDefault();
      onOpenChange(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onOpenChange]);
  return (
    <div
      {...rest}
      ref={contentRef}
      role="region"
      aria-label={label}
      aria-modal={undefined}
      tabIndex={-1}
      data-state="open"
      className={cx("pt-drawer", `pt-drawer--${size}`, className)}
    >
      {children}
    </div>
  );
}
