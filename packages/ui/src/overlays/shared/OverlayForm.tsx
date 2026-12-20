import type { FormEvent, ReactNode } from "react";

export interface OverlayFormProps {
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}

/**
 * Internal: wraps a Modal/Sheet body + footer in a form when `onSubmit` is set, otherwise
 * renders the children as they are. The form is a flex column so the body keeps scrolling.
 */
export function OverlayForm({ onSubmit, children }: OverlayFormProps) {
  if (!onSubmit) return <>{children}</>;
  return (
    <form
      className="pt-overlay-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // React bubbles synthetic events through portals: keep a dialog form from also
        // submitting a page form that happens to render the dialog.
        event.stopPropagation();
        onSubmit(event);
      }}
    >
      {children}
    </form>
  );
}
