import { useId } from "react";
import type { HTMLAttributes, ReactElement, ReactNode } from "react";
import { Popover as RadixPopover } from "radix-ui";
import { IconButton } from "../../primitives";
import { cx } from "../../utils/cx";
import { composeEscapeKeyDown } from "../shared/focus";

/** sm 300px · md 360px · lg 430px (anchored mini-task, e.g. Import). */
export type PopoverWidth = "sm" | "md" | "lg";
export type PopoverAlign = "start" | "center" | "end";
export type PopoverSide = "top" | "right" | "bottom" | "left";

export interface PopoverProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> {
  /** The anchor. A single element that accepts a ref (Button, IconButton). */
  trigger: ReactElement;
  children: ReactNode;
  /** Header title with a close button. Omit for bare popovers (filters, pickers) and pass `aria-label`. */
  title?: string;
  description?: string;
  /** Right-aligned actions on a subtle band with a top hairline. */
  footer?: ReactNode;
  width?: PopoverWidth;
  align?: PopoverAlign;
  side?: PopoverSide;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Anchored panel for a small task. Escape and outside click close it; focus returns to the trigger. */
export function Popover({
  trigger,
  children,
  title,
  description,
  footer,
  width = "md",
  align = "end",
  side = "bottom",
  open,
  onOpenChange,
  className,
  ...rest
}: PopoverProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descriptionId = `${baseId}-description`;

  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align={align}
          side={side}
          sideOffset={8}
          collisionPadding={16}
          className={cx("pt-popover", `pt-popover--${width}`, className)}
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={description ? descriptionId : undefined}
          // A non-empty search field inside clears on Escape before the popover closes.
          onEscapeKeyDown={composeEscapeKeyDown()}
          {...rest}
        >
          {title && (
            <header className="pt-popover__head">
              <div className="pt-popover__head-copy">
                <h2 id={titleId} className="pt-popover__title">
                  {title}
                </h2>
                {description && (
                  <p id={descriptionId} className="pt-popover__description">
                    {description}
                  </p>
                )}
              </div>
              <RadixPopover.Close asChild>
                <IconButton icon="x" label="Close" variant="ghost" size="xs" tooltip={false} />
              </RadixPopover.Close>
            </header>
          )}
          <div className="pt-popover__body">{children}</div>
          {footer && <footer className="pt-popover__foot">{footer}</footer>}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
