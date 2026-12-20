import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";

export type TagTone = "neutral" | "work" | "person";
export type TagSize = "sm" | "md";

type Removable =
  | {
      /** Renders a trailing × button. */
      onRemove: () => void;
      /** Required with `onRemove`: accessible name of the × button, e.g. "Remove Goa". */
      removeLabel: string;
    }
  | { onRemove?: undefined; removeLabel?: undefined };

export type TagProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> &
  Removable & {
    icon?: IconName;
    tone?: TagTone;
    /** `md` 24px (default), `sm` 20px. */
    size?: TagSize;
    children: ReactNode;
  };

/** Soft-rect label chip for categories, attributes and removable selections. Not for status. */
export function Tag({ icon, tone = "neutral", size = "md", onRemove, removeLabel, className, children, ...rest }: TagProps) {
  return (
    <span
      className={cx("pt-tag", `pt-tag--${tone}`, `pt-tag--${size}`, onRemove && "pt-tag--removable", className)}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === "sm" ? "xs" : "sm"} />}
      <span className="pt-tag__label">{children}</span>
      {onRemove && (
        <button type="button" className="pt-tag__remove" aria-label={removeLabel} onClick={onRemove}>
          <Icon name="x" size="xs" />
        </button>
      )}
    </span>
  );
}
