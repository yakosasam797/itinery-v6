import { useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import { Meter } from "../../primitives";
import { cx } from "../../utils/cx";
import { formatters } from "../shared/format";

export interface ChecklistItem {
  id: string;
  /** Imperative, e.g. "Add a service or property". */
  label: string;
  done: boolean;
  description?: string;
  /** Shown for open items only: a brand/ghost sm Button ("Open", "Edit vendor"). */
  action?: ReactNode;
}

export interface ChecklistProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children"> {
  /** e.g. "Finish setup". */
  title?: string;
  /** One line under the title. */
  description?: string;
  items: ChecklistItem[];
  /**
   * Draws its own card (border, radius, 16/20 padding) so it can sit in a rail without a
   * wrapping Panel. Default true. Inside a Panel body the frame is dropped automatically.
   */
  framed?: boolean;
}

/**
 * Setup checklist: title with a right-aligned "2 of 5 done" count, a full-width progress
 * bar under the header, then check-circle / circle-dashed items with an action per open item.
 */
export function Checklist({ title, description, items, framed = true, className, ...rest }: ChecklistProps) {
  const titleId = useId();
  const format = formatters();
  const done = items.filter((item) => item.done).length;
  const progress = `${format.number(done)} of ${format.number(items.length)} done`;

  return (
    <section className={cx("pt-checklist", framed && "pt-checklist--framed", className)} aria-labelledby={title ? titleId : undefined} {...rest}>
      <div className="pt-checklist__head">
        {title && (
          <h2 className="pt-checklist__title" id={titleId}>
            {title}
          </h2>
        )}
        <span className="pt-checklist__count">{progress}</span>
        {description && <p className="pt-checklist__description">{description}</p>}
      </div>
      <Meter
        className="pt-checklist__meter"
        value={done}
        max={Math.max(items.length, 1)}
        tone="success"
        size="sm"
        aria-label={title ? `${title} progress` : "Checklist progress"}
        aria-valuetext={progress}
      />
      <ul className="pt-checklist__list" role="list">
        {items.map((item) => (
          <li key={item.id} className="pt-checklist__item" data-done={item.done || undefined}>
            <Icon
              name={item.done ? "check-circle" : "circle-dashed"}
              size="lg"
              label={item.done ? "Done" : "To do"}
              className="pt-checklist__check"
            />
            <span className="pt-checklist__copy">
              <span className="pt-checklist__label">{item.label}</span>
              {item.description && <span className="pt-checklist__item-description">{item.description}</span>}
            </span>
            {!item.done && item.action != null && <span className="pt-checklist__action">{item.action}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
