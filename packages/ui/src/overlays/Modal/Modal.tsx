import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, HTMLAttributes, ReactNode } from "react";
import { Dialog } from "radix-ui";
import { HeadingLevelProvider, IconButton } from "../../primitives";
import { cx } from "../../utils/cx";
import { composeEscapeKeyDown, focusFirstField, prefersReducedMotion, useReturnFocus } from "../shared/focus";
import { OverlayForm } from "../shared/OverlayForm";

/** sm 480px · md 640px · form 720px (staged query; desktop height ≤ 70dvh) · lg 1040px (section nav). */
export type ModalSize = "sm" | "md" | "form" | "lg";

export interface ModalSection {
  /** `id` of an element inside the modal body (e.g. `<FormSection id="contact">`). */
  id: string;
  label: string;
}

export interface ModalProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children" | "onSubmit"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Override close focus after a successful workflow transition; preventDefault when handled. */
  onCloseAutoFocus?: (event: Event) => void;
  /** Dialog title (Onest). Sentence case, describes the task: "Edit vendor". */
  title: string;
  /** Optional visible title composition (e.g. a full-title Menu trigger). `title` remains the accessible name; disable interactive content while busy. */
  titleContent?: ReactNode;
  /** Optional labelled control beside the title, such as a query-type menu. Disable it while busy. */
  titleAction?: ReactNode;
  /** Owner-requested staged New query chooser context. Omitted for ordinary dialog headers. */
  eyebrow?: string;
  /** One short supporting line under the title. */
  description?: string;
  size?: ModalSize;
  children: ReactNode;
  /** Actions, right aligned: Cancel (secondary) then the primary action. */
  footer?: ReactNode;
  /**
   * Makes the modal a form: body + footer are wrapped in `<form noValidate>`, so Enter in a
   * field and a footer `<Button type="submit">` both call this. The default (page navigation)
   * is already prevented and the event does not bubble to forms outside the portal.
   */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /**
   * true while the form is saving: Escape, an outside click and the close button cannot dismiss it
   * (the close button is disabled and the dialog is aria-busy). Pair with a footer `<Button loading>`.
   */
  busy?: boolean;
  /**
   * Section jump links rendered under the header. Each entry scrolls the body to the
   * element with the matching id; the section in view (scroll spy) is marked `aria-current`.
   * With `nav`, the body has no padding: sections (FormSection) draw their own.
   */
  nav?: ModalSection[];
}

/** Centered dialog: header (title, description, close) · optional section nav · scrolling body · footer. */
export function Modal({
  open,
  onOpenChange,
  onCloseAutoFocus,
  title,
  titleContent,
  titleAction,
  eyebrow,
  description,
  size = "md",
  children,
  footer,
  nav,
  onSubmit,
  busy = false,
  className,
  ...rest
}: ModalProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const returnFocus = useReturnFocus(open);
  // busy: nothing may close the dialog (Escape, outside click, close button) until saving settles.
  const handleOpenChange = (next: boolean) => {
    if (busy && !next) return;
    onOpenChange(next);
  };
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const hasNav = Boolean(nav && nav.length > 0);
  const [activeId, lockActive] = useSectionSpy(body, hasNav ? nav! : EMPTY_SECTIONS);

  const jumpTo = useCallback(
    (id: string) => {
      if (!body) return;
      const target = document.getElementById(id);
      if (!target || !body.contains(target)) return;
      const top = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
      lockActive(id);
      if (typeof body.scrollTo === "function") body.scrollTo({ top, behavior });
      else body.scrollTop = top;
    },
    [body, lockActive],
  );

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="pt-modal-overlay">
          <Dialog.Content
            ref={contentRef}
            className={cx("pt-modal", `pt-modal--${size}`, hasNav && "pt-modal--sectioned", className)}
            onOpenAutoFocus={(event) => focusFirstField(event, body, contentRef.current)}
            onCloseAutoFocus={(event) => {onCloseAutoFocus?.(event); if (!event.defaultPrevented) returnFocus(event);}}
            // Escape in a non-empty search field clears it before the dialog closes.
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
                {eyebrow && <p className="pt-overlay-head__eyebrow">{eyebrow}</p>}
                {titleAction ? <div className="pt-modal__title-row">
                  <Dialog.Title className="pt-overlay-head__title" aria-label={titleContent != null ? title : undefined}>{titleContent ?? title}</Dialog.Title>
                  <div className="pt-modal__title-action">{titleAction}</div>
                </div> : <Dialog.Title className="pt-overlay-head__title" aria-label={titleContent != null ? title : undefined}>{titleContent ?? title}</Dialog.Title>}
                {description && (
                  <Dialog.Description className="pt-overlay-head__description">{description}</Dialog.Description>
                )}
              </div>
              <Dialog.Close asChild>
                <IconButton icon="x" label="Close" size="md" tooltip={false} disabled={busy} />
              </Dialog.Close>
            </header>

            {hasNav && (
              <nav className="pt-modal__nav" aria-label={`${title} sections`}>
                {nav!.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    className="pt-modal__nav-link"
                    aria-current={activeId === section.id ? "true" : undefined}
                    onClick={() => jumpTo(section.id)}
                  >
                    {section.label}
                  </button>
                ))}
              </nav>
            )}

            <OverlayForm onSubmit={onSubmit}>
              <div ref={setBody} className="pt-overlay-body pt-modal__body">
                {/* The dialog title is the h2, so FormSection titles inside are h3. */}
                <HeadingLevelProvider level={3}>{children}</HeadingLevelProvider>
              </div>

              {footer && <footer className="pt-overlay-foot">{footer}</footer>}
            </OverlayForm>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const EMPTY_SECTIONS: ModalSection[] = [];

/**
 * Scroll spy for the section nav. The active section is the last one whose top has
 * passed a line near the top of the scrolling body (30% of its height, at most 120px);
 * at the very bottom the last section wins. A nav click locks the clicked section as
 * active until the user scrolls by hand (wheel, touch, keys), because short trailing
 * sections can never reach the top line.
 */
function useSectionSpy(root: HTMLElement | null, sections: ModalSection[]) {
  const ids = sections.map((section) => section.id).join("\u0000");
  const [activeId, setActiveId] = useState<string | undefined>(sections[0]?.id);
  const locked = useRef(false);

  useEffect(() => {
    const list = ids ? ids.split("\u0000") : [];
    setActiveId((current) => (current && list.includes(current) ? current : list[0]));
    if (!root || list.length === 0) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      if (locked.current) return;
      const rootTop = root.getBoundingClientRect().top;
      const line = rootTop + Math.min(root.clientHeight * 0.3, 120);
      const atEnd = root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
      let next = list[0];
      for (const id of list) {
        const element = document.getElementById(id);
        if (!element || !root.contains(element)) continue;
        if (atEnd || element.getBoundingClientRect().top <= line) next = id;
      }
      setActiveId(next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const unlock = () => {
      locked.current = false;
    };

    root.addEventListener("scroll", onScroll, { passive: true });
    root.addEventListener("wheel", unlock, { passive: true });
    root.addEventListener("touchmove", unlock, { passive: true });
    root.addEventListener("keydown", unlock);
    root.addEventListener("pointerdown", unlock); // includes dragging the scrollbar
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("scroll", onScroll);
      root.removeEventListener("wheel", unlock);
      root.removeEventListener("touchmove", unlock);
      root.removeEventListener("keydown", unlock);
      root.removeEventListener("pointerdown", unlock);
    };
  }, [root, ids]);

  const lock = useCallback((id: string) => {
    locked.current = true;
    setActiveId(id);
  }, []);

  return [activeId, lock] as const;
}
