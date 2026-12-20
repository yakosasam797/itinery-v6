import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface FormFooterProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Sticks to the bottom of the scrolling page with a translucent surface (default). false inside Modal/Sheet footers. */
  sticky?: boolean;
  /** Left-aligned content: a save-state note, "Delete" link, or step info. Stacks above the actions when narrow. */
  start?: ReactNode;
  /** Actions, right aligned: Cancel (secondary) then the primary action last. */
  children: ReactNode;
}

/**
 * Action row at the end of a form. Below 560px of its own width the `start` content
 * stacks above the actions so it never squeezes the buttons; the actions keep their
 * natural width (right aligned), except a Cancel + primary pair, which splits the row.
 */
export function FormFooter({ sticky = true, start, className, children, ...rest }: FormFooterProps) {
  return (
    <div className={cx("pt-form-footer", sticky && "pt-form-footer--sticky", className)} {...rest}>
      <div className="pt-form-footer__row">
        {start ? <div className="pt-form-footer__start">{start}</div> : null}
        <div className="pt-form-footer__actions">{children}</div>
      </div>
    </div>
  );
}
