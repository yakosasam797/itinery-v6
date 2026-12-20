import { Children, Fragment, isValidElement, useEffect } from "react";
import type { HTMLAttributes, ReactElement, ReactNode } from "react";
import { cx } from "../../utils/cx";
import { devWarn } from "../shared/dev";
import { formatters } from "../shared/format";

interface PageHeaderBaseProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children"> {
  /** The page name. Must match the last breadcrumb and describe the primary action's page. */
  title: string;
  /** ONE line of context, truncated with an ellipsis. Omit when the title says enough. */
  description?: string;
  /** Right-aligned Buttons (size sm): at most one primary plus two others. Overflow → Menu. */
  actions?: ReactNode;
}

export interface PageHeaderDefaultProps extends PageHeaderBaseProps {
  variant?: "default";
  /** Record count shown as a mono chip after the title. */
  count?: number;
  /** A status chip for the page (rare on list pages). */
  status?: ReactNode;
  date?: never;
}

/**
 * EXPERIMENTAL. Workspace home: a centred greeting ("Good morning, Asha") with the date caption above it
 * and the quick actions (Buttons size md) centred under it.
 */
export interface PageHeaderGreetingProps extends PageHeaderBaseProps {
  variant: "greeting";
  /**
   * Civil "YYYY-MM-DD" or an instant. The component writes the caption: "Monday 5 October", or with an
   * instant "Monday 5 October · 10:30" (agency time zone). It is the only thing allowed above the title.
   */
  date: string;
  count?: never;
  status?: never;
}

export type PageHeaderProps = PageHeaderDefaultProps | PageHeaderGreetingProps;

const CIVIL = /^\d{4}-\d{2}-\d{2}$/;

/** "Monday 5 October · 10:30" — weekday, day and month (no year: it is today), plus the time for an instant. */
export function greetingDateCaption(date: string): string {
  const f = formatters();
  const day = f.longDate(date).replace(/,/g, "").replace(/ \d{4}$/, "");
  return CIVIL.test(date) ? day : `${day} · ${f.time(date)}`;
}

/** Flattens fragments so `<>{a}{b}</>` counts as two actions. */
function flattenActions(node: ReactNode): ReactElement[] {
  const out: ReactElement[] = [];
  Children.forEach(node, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) out.push(...flattenActions((child.props as { children?: ReactNode }).children));
    else out.push(child);
  });
  return out;
}

/**
 * Page title row + optional one-line description. Exactly two lines at most:
 * there is deliberately no eyebrow / kicker / overline slot. The greeting variant's date caption
 * is generated from `date`, so it can only ever be the date line.
 */
export function PageHeader(props: PageHeaderProps) {
  const { title, description, actions, className } = props;
  useEffect(() => {
    if (actions == null) return;
    const items = flattenActions(actions);
    if (items.length > 3) {
      devWarn(`PageHeader "${title}" has ${items.length} actions. Keep at most 3 (one primary); move the rest into a Menu.`);
    }
    const primaries = items.filter((item) => (item.props as { variant?: string }).variant === "primary").length;
    if (primaries > 1) {
      devWarn(`PageHeader "${title}" has ${primaries} primary buttons. Use one primary; make the others variant="brand" or "secondary".`);
    }
  }, [actions, title]);

  if (props.variant === "greeting") {
    const { variant: _variant, title: _title, description: _description, actions: _actions, className: _className, date, count: _count, status: _status, ...rest } = props;
    return (
      <header className={cx("pt-page-header", "pt-page-header--greeting", className)} {...rest}>
        <p className="pt-page-header__date">{greetingDateCaption(date)}</p>
        <h1 className="pt-page-header__title">{title}</h1>
        {description && <p className="pt-page-header__description">{description}</p>}
        {actions != null && (
          <div className="pt-page-header__actions" role="group" aria-label="Quick actions">
            {actions}
          </div>
        )}
      </header>
    );
  }

  const { variant: _variant, title: _title, description: _description, actions: _actions, className: _className, count, status, date: _date, ...rest } = props;
  return (
    <header className={cx("pt-page-header", className)} {...rest}>
      {/* DOM order = reading order on phones: title, description, then actions. On wide
          workspaces CSS grid lifts the actions onto the title row. */}
      <div className="pt-page-header__heading">
        <h1 className="pt-page-header__title">{title}</h1>
        {count != null && <span className="pt-page-header__count">{formatters().number(count)}</span>}
        {status != null && <span className="pt-page-header__status">{status}</span>}
      </div>
      {description && (
        <p className="pt-page-header__description" title={description}>
          {description}
        </p>
      )}
      {actions != null && <div className="pt-page-header__actions">{actions}</div>}
    </header>
  );
}
