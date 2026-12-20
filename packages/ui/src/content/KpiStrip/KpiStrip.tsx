import { useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Skeleton, Tooltip } from "../../primitives";
import { cx } from "../../utils/cx";
import { formatters } from "../shared/format";

export interface KpiItemBase {
  id?: string;
  label: string;
  value: ReactNode;
  /** All icons share one neutral colour. Status meaning belongs to the value. */
  icon?: IconName;
  tone?: "default" | "neutral" | "success" | "danger" | "warning" | "info";
  /** Supplementary focus/hover tooltip and accessible description; never a third visible row. */
  hint?: ReactNode;
  mono?: boolean;
  now?: boolean;
}

/** Every figure opens the page, list or tab that explains it. */
export type KpiItem = KpiItemBase & (
  | { href: string; onSelect?: () => void }
  | { href?: never; onSelect: () => void }
);

export interface KpiStripProps extends Omit<HTMLAttributes<HTMLElement>, "children" | "title"> {
  label?: string;
  title?: string;
  actions?: ReactNode;
  items: KpiItem[];
  columns?: 2 | 3 | 4;
  loading?: boolean;
  loadingCount?: number;
}

function TileBody({ item }: { item: KpiItem }) {
  const numeric = typeof item.value === "number";
  return (
    <>
      {item.icon && <span className="pt-kpi-strip__icon" aria-hidden="true"><Icon name={item.icon} size="md" /></span>}
      <span className="pt-kpi-strip__content">
        <span className="pt-kpi-strip__label"><span className="pt-kpi-strip__label-text">{item.label}</span>{item.now && <span className="pt-kpi-strip__now">Now</span>}</span>
        <span className={cx("pt-kpi-strip__value", (numeric || item.mono) && "pt-kpi-strip__value--mono")} data-tone={item.tone}>
          {numeric ? formatters().number(item.value as number) : item.value}
        </span>
      </span>
      <span className="pt-kpi-strip__arrow" aria-hidden="true"><Icon name="arrow-right" size="sm" /></span>
    </>
  );
}

function KpiTile({ item }: { item: KpiItem }) {
  const hintId = useId();
  const description = item.hint != null ? hintId : undefined;
  const body = <TileBody item={item} />;
  const tile = item.href
    ? <a className="pt-kpi-strip__tile pt-kpi-strip__tile--action" href={item.href} onClick={item.onSelect} aria-describedby={description}>{body}</a>
    : <button type="button" className="pt-kpi-strip__tile pt-kpi-strip__tile--action" onClick={item.onSelect} aria-describedby={description}>{body}</button>;
  return <><Tooltip content={<>{item.label}{item.hint != null && <><br />{item.hint}</>}</>}>{tile}</Tooltip>{item.hint != null && <span id={hintId} className="pt-kpi-strip__hint">{item.hint}</span>}</>;
}

/** Canonical summary and KPI composition. Every tile drills into its relevant page; no charts. */
export function KpiStrip({ label, title, actions, items, columns, loading = false, loadingCount = 4, className, ...rest }: KpiStripProps) {
  const titleId = useId();
  const count = loading ? loadingCount : items.length;
  const cols = columns ?? Math.min(4, Math.max(1, count));
  return (
    <section className={cx("pt-kpi-strip", `pt-kpi-strip--cols-${cols}`, className)} aria-labelledby={title ? titleId : undefined} {...rest}>
      {(title || actions) && <div className="pt-kpi-strip__head">
        {title && <h2 className="pt-kpi-strip__title" id={titleId}>{title}</h2>}
        {actions && <div className="pt-kpi-strip__actions">{actions}</div>}
      </div>}
      <ul className="pt-kpi-strip__grid" aria-label={label ?? title ?? "Key figures"} aria-busy={loading || undefined}>
        {loading ? Array.from({ length: count }, (_, i) => <li key={i} className="pt-kpi-strip__item">
          <span className="pt-kpi-strip__tile">
            <span className="pt-kpi-strip__icon pt-kpi-strip__icon--loading" aria-hidden="true"><Skeleton width="100%" height="100%" radius="md" /></span>
            <span className="pt-kpi-strip__content"><Skeleton width="60%" height={10} /><Skeleton width="35%" height={18} /></span>
          </span>
        </li>) : items.map((item, i) => <li key={item.id ?? `${item.label}-${i}`} className="pt-kpi-strip__item">
          <KpiTile item={item} />
        </li>)}
      </ul>
    </section>
  );
}
