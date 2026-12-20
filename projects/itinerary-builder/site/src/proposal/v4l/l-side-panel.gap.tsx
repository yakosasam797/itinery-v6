// DS-GAP: the DS has Drawer and Sheet (overlays, which the owner's surface rule keeps for notifications) but no panel
// that sits in the page layout. This side panel takes the builder's right column (where the customer view sits) and
// pushes the editor instead of covering it: the day being edited stays visible. Anatomy follows Drawer: title,
// one-line description, close; a scrolling body; a footer with one primary. On narrow windows it takes the editor's
// place in the page, with Back. Proposed DS addition: `SidePanel` (inline, push) in `patterns`.
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@paryatech/ui";

export function SidePanel({ title, description, onClose, onBack, footer, children, mode, labelId = "lb-panel-title", actions }: {
  title: string;
  description?: string;
  onClose: () => void;
  /** Shown as ← before the title (e.g. back from the manual form to search). */
  onBack?: () => void;
  footer?: ReactNode;
  children: ReactNode;
  /** "panel": the right column; "inline": in place of the editor (narrow windows). */
  mode: "panel" | "inline";
  labelId?: string;
  /** V4 · M: header actions before Close (e.g. the detail view's Edit pencil). */
  actions?: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && root.current?.contains(document.activeElement)) { event.preventDefault(); onClose(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Inline (narrow windows): the panel takes the editor's place, so bring its top (title and search) into view under
  // the sticky header, after the search field has taken focus.
  useEffect(() => {
    if (mode !== "inline") return;
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => root.current?.scrollIntoView({ block: "start" })); });
    return () => cancelAnimationFrame(frame);
  }, [mode]);
  return <aside ref={root} className="jb-live lb-panel" data-mode={mode} aria-labelledby={labelId}>
    <header className="lb-panel-head">
      {onBack && <IconButton icon="arrow-left" size="sm" variant="ghost" label="Back" onClick={onBack} />}
      <div className="lb-panel-title">
        <h2 id={labelId} tabIndex={-1}>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {actions}
      <IconButton icon="x" size="sm" variant="ghost" label="Close" onClick={onClose} />
    </header>
    <div className="lb-panel-body">{children}</div>
    {footer && <footer className="lb-panel-foot">{footer}</footer>}
  </aside>;
}
