import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Avatar } from "../../primitives";
import type { AvatarTone } from "../../primitives";
import { DocumentTypeTile } from "../../domain";
import type { DocumentType } from "../../domain";
import { cx } from "../../utils/cx";
import { formatDate, formatDateRange, formatMoney } from "../format";

type DivProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "title">;

export interface EntityCellMedia {
  /** Thumbnail URL (falls back to initials if it fails). */
  src?: string;
  /** Name for initials; defaults to the cell title. */
  name?: string;
  /** Icon tile instead of a photo/initials. */
  icon?: IconName;
  /** Initials/icon tone: work (organisations, default) or person (people). */
  tone?: AvatarTone;
  /** Document rows: a 40px DocumentTypeTile (mono code, e.g. GST, PASS) instead of a photo/icon. Wins over src/icon. */
  documentType?: DocumentType;
}

export interface EntityCellProps extends DivProps {
  title: string;
  /** Mono record code on the secondary line alongside the subtitle, e.g. "V-TRAILMAKERS" (no brackets). */
  code?: string;
  subtitle?: ReactNode;
  media?: EntityCellMedia;
  /** Small inline markers after the title, e.g. <Tag size="sm">Primary</Tag>. The title truncates first; tags never wrap. */
  tags?: ReactNode;
}

function EntityMedia({ media, title }: { media: EntityCellMedia; title: string }) {
  const tone = media.tone ?? "work";
  if (media.documentType) return <DocumentTypeTile type={media.documentType} size="lg" />;
  if (media.icon && !media.src) {
    return (
      <span className={cx("pt-entity-cell__tile", `pt-entity-cell__tile--${tone}`)} aria-hidden="true">
        <Icon name={media.icon} size="lg" />
      </span>
    );
  }
  return <Avatar name={media.name ?? title} src={media.src} size="lg" tone={tone} aria-hidden="true" />;
}

/** Primary cell of a record list: 40px media + title (600) + inline tags + mono code. */
export function EntityCell({ title, code, subtitle, media, tags, className, ...rest }: EntityCellProps) {
  return (
    <div className={cx("pt-entity-cell", className)} {...rest}>
      {media && <EntityMedia media={media} title={title} />}
      <span className="pt-entity-cell__text">
        <span className="pt-cell-heading">
          <span className="pt-entity-cell__title" title={title}>
            {title}
          </span>
          {tags != null && tags !== false && <span className="pt-cell-heading__tags">{tags}</span>}
        </span>
        {(code || subtitle) && (
          <span className="pt-entity-cell__meta">
            {code && <span className="pt-entity-cell__code">{code}</span>}
            {code && subtitle && <span className="pt-entity-cell__separator" aria-hidden="true">·</span>}
            {subtitle && <span className="pt-entity-cell__subtitle">{subtitle}</span>}
          </span>
        )}
      </span>
    </div>
  );
}

export interface IconTextCellProps extends DivProps {
  icon: IconName;
  children: ReactNode;
  tone?: "default" | "muted" | "danger";
}

/** 14px icon + text, e.g. location with "map-pin". */
export function IconTextCell({ icon, tone = "default", className, children, ...rest }: IconTextCellProps) {
  return (
    <div className={cx("pt-icon-text-cell", `pt-icon-text-cell--${tone}`, className)} {...rest}>
      <Icon name={icon} size="sm" className="pt-icon-text-cell__icon" />
      <span className="pt-icon-text-cell__text">{children}</span>
    </div>
  );
}

export interface PersonCellProps extends DivProps {
  name: string;
  subtitle?: string;
  avatarSrc?: string;
  /** Small inline markers after the name, e.g. <Tag size="sm">You</Tag>. The name truncates first. */
  tags?: ReactNode;
}

/** Owner / assignee / contact: 26px avatar + name (+ inline tags) + optional sub-line. */
export function PersonCell({ name, subtitle, avatarSrc, tags, className, ...rest }: PersonCellProps) {
  return (
    <div className={cx("pt-person-cell", className)} {...rest}>
      <Avatar name={name} src={avatarSrc} size="sm" tone="person" aria-hidden="true" />
      <span className="pt-person-cell__text">
        <span className="pt-cell-heading">
          <span className="pt-person-cell__name" title={name}>
            {name}
          </span>
          {tags != null && tags !== false && <span className="pt-cell-heading__tags">{tags}</span>}
        </span>
        {subtitle && <span className="pt-person-cell__subtitle">{subtitle}</span>}
      </span>
    </div>
  );
}

export interface StackCellProps extends DivProps {
  primary: ReactNode;
  secondary?: ReactNode;
  /** Mono primary line (references, counts). */
  mono?: boolean;
}

/** Two-line text cell: primary (13.5) over secondary (12.5 muted). */
export function StackCell({ primary, secondary, mono = false, className, ...rest }: StackCellProps) {
  return (
    <div className={cx("pt-stack-cell", mono && "pt-stack-cell--mono", className)} {...rest}>
      <span className="pt-stack-cell__primary">{primary}</span>
      {secondary != null && secondary !== "" && <span className="pt-stack-cell__secondary">{secondary}</span>}
    </div>
  );
}

export interface MoneyCellProps extends DivProps {
  /** Major units (rupees). */
  amount: number;
  /** ISO currency. Default INR. */
  currency?: string;
  /** Second line, e.g. "₹30,000 due". */
  note?: ReactNode;
  tone?: "default" | "success" | "danger";
  /** Tone of the note line. Defaults to muted. */
  noteTone?: "muted" | "danger";
}

/** Right-aligned mono amount ("₹3,00,000"), Indian grouping, paise only when non-zero. Use with column align "end". */
export function MoneyCell({ amount, currency = "INR", note, tone = "default", noteTone = "muted", className, ...rest }: MoneyCellProps) {
  return (
    <div className={cx("pt-money-cell", `pt-money-cell--${tone}`, className)} {...rest}>
      <span className="pt-money-cell__amount">{formatMoney(amount, currency)}</span>
      {note != null && <span className={cx("pt-money-cell__note", `pt-money-cell__note--${noteTone}`)}>{note}</span>}
    </div>
  );
}

export interface DateCellProps extends DivProps {
  /** Civil date "YYYY-MM-DD" or an offset-qualified instant. The range start when `to` is set. */
  value: string;
  /** Range end (same kind as `value`): renders "12–16 Dec 2026" via @paryatech/format dateRange. */
  to?: string;
  /** Leading calendar icon. */
  icon?: boolean;
  tone?: "default" | "danger";
}

/** Mono date "12 Dec 2026" (or range "12–16 Dec 2026") via @paryatech/format. */
export function DateCell({ value, to, icon = false, tone = "default", className, ...rest }: DateCellProps) {
  return (
    <div className={cx("pt-date-cell", `pt-date-cell--${tone}`, className)} {...rest}>
      {icon && <Icon name="calendar" size="sm" className="pt-date-cell__icon" />}
      {to ? (
        <span className="pt-date-cell__value" data-from={value} data-to={to}>
          {formatDateRange(value, to)}
        </span>
      ) : (
        <time className="pt-date-cell__value" dateTime={value}>
          {formatDate(value)}
        </time>
      )}
    </div>
  );
}
