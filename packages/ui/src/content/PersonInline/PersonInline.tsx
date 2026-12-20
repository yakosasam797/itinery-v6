import type { HTMLAttributes } from "react";
import { Avatar } from "../../primitives";
import type { AvatarTone } from "../../primitives";
import { cx } from "../../utils/cx";

export interface PersonInlineProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Full name; also the initials source. */
  name: string;
  /** One quiet line under the name, e.g. "Relationship owner". */
  subtitle?: string;
  avatarSrc?: string;
  /** Avatar size: `xs` 20px (single line, dense lists) or `sm` 26px (default). */
  size?: "xs" | "sm";
  /** `person` (pink, default) for people; `work` (teal) for teams and organisations. */
  tone?: AvatarTone;
}

/**
 * Avatar + name (+ subtitle) inline, for detail lists: Owner, Assignee, Created by in a
 * DescriptionList or ItemList value. Tables use PersonCell.
 */
export function PersonInline({ name, subtitle, avatarSrc, size = "sm", tone = "person", className, ...rest }: PersonInlineProps) {
  return (
    <span className={cx("pt-person-inline", `pt-person-inline--${size}`, className)} {...rest}>
      <Avatar className="pt-person-inline__avatar" name={name} src={avatarSrc} size={size} tone={tone} aria-hidden="true" />
      <span className="pt-person-inline__text">
        <span className="pt-person-inline__name">{name}</span>
        {subtitle && <span className="pt-person-inline__subtitle">{subtitle}</span>}
      </span>
    </span>
  );
}
