import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";

export type EmptyStateVariant = "first-use" | "no-results" | "error" | "permission";

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> {
  /**
   * first-use: nothing exists yet (context icon + primary create action);
   * no-results: search/filters matched nothing (secondaryAction "Clear filters");
   * error: loading failed (action "Try again"); permission: no access.
   */
  variant?: EmptyStateVariant;
  /** Context icon. Defaults per variant: first-use "inbox", no-results "search", error "alert-triangle", permission "lock". */
  icon?: IconName;
  /** Defaults per variant ("No results", "Something went wrong", …); always pass a specific one for first-use. */
  title?: string;
  description?: string;
  /** Primary action (Button variant "primary" for first-use, "secondary" for "Try again"). */
  action?: ReactNode;
  /** Secondary action (e.g. Button "Clear filters"). */
  secondaryAction?: ReactNode;
  /** md for tables/pages (default), sm inside panels. */
  size?: "sm" | "md";
  /** Heading level of the title. Default 3. */
  headingLevel?: 2 | 3 | 4;
}

const DEFAULTS: Record<EmptyStateVariant, { icon: IconName; title: string }> = {
  "first-use": { icon: "inbox", title: "Nothing here yet" },
  "no-results": { icon: "search", title: "No results" },
  error: { icon: "alert-triangle", title: "Something went wrong" },
  permission: { icon: "lock", title: "You don't have access" },
};

/** Centered card for empty tables, lists and panels. */
export function EmptyState({
  variant = "first-use",
  icon,
  title,
  description,
  action,
  secondaryAction,
  size = "md",
  headingLevel = 3,
  className,
  ...rest
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  const defaults = DEFAULTS[variant];
  return (
    <div
      role={variant === "error" ? "alert" : variant === "no-results" ? "status" : undefined}
      className={cx("pt-empty-state", `pt-empty-state--${size}`, `pt-empty-state--${variant}`, className)}
      {...rest}
    >
      <span className="pt-empty-state__icon" aria-hidden="true">
        <Icon name={icon ?? defaults.icon} size="lg" />
      </span>
      <Heading className="pt-empty-state__title">{title ?? defaults.title}</Heading>
      {description && <p className="pt-empty-state__description">{description}</p>}
      {(action || secondaryAction) && (
        <div className="pt-empty-state__actions">
          {secondaryAction}
          {action}
        </div>
      )}
    </div>
  );
}
