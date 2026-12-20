// V4 · J left rails: the list beside the editor in Days, Stays and Transport. Each row is a navigation button;
// arrow keys move between rows. Marks say what is booked (filled), missing (open, warning) or not needed (none).
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { Button, Icon, Tooltip, type IconName } from "@paryatech/ui";
import type { Mark } from "./j-model";

export interface RailItem {
  id: string;
  /** Two-digit day number or a small icon. */
  lead: ReactNode;
  title: string;
  detail?: string;
  /** Marks shown at the end of the row, in the rail's column order. */
  marks?: { mark: Mark; label: string }[];
  /** A single status line instead of marks (Stays, Transport). */
  status?: { tone: "done" | "missing" | "none"; text: string };
}

export function JRail({ label, columns, items, selected, onSelect, footer, idPrefix }: {
  label: string;
  /** Column icons above the marks, e.g. stay, transport, plan. */
  columns?: { icon: IconName; label: string }[];
  items: RailItem[];
  selected: string | undefined;
  onSelect: (id: string) => void;
  footer?: ReactNode;
  idPrefix: string;
}) {
  const list = useRef<HTMLOListElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const keys: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity };
    if (!(event.key in keys)) return;
    const index = items.findIndex(({ id }) => id === (event.target as HTMLElement).dataset.railId);
    if (index < 0) return;
    event.preventDefault();
    const step = keys[event.key];
    const next = step === -Infinity ? 0 : step === Infinity ? items.length - 1 : Math.min(items.length - 1, Math.max(0, index + step));
    const id = items[next].id;
    list.current?.querySelector<HTMLElement>(`[data-rail-id="${id}"]`)?.focus();
    onSelect(id);
  };
  return <nav className="jb-rail" aria-label={label}>
    <div className="jb-rail-head">
      <h2 className="jb-rail-title">{label}</h2>
      {columns && <span className="jb-rail-columns">
        {columns.map((column) => <Tooltip key={column.label} content={column.label}>
          <span className="jb-rail-column" aria-label={column.label} role="img"><Icon name={column.icon} size="xs" /></span>
        </Tooltip>)}
      </span>}
    </div>
    <ol ref={list} className="jb-rail-list" onKeyDown={onKeyDown}>
      {items.map((item) => {
        const current = item.id === selected;
        const spoken = [item.title, item.detail, ...(item.marks ?? []).map(({ label: text }) => text), item.status?.text].filter(Boolean).join(", ");
        return <li key={item.id}>
          <button type="button" id={`${idPrefix}-${item.id}`} data-rail-id={item.id} className="jb-rail-item"
            aria-current={current ? "true" : undefined} aria-label={spoken} tabIndex={current || (!selected && item === items[0]) ? 0 : -1}
            onClick={() => onSelect(item.id)}>
            <span className="jb-rail-lead" aria-hidden="true">{item.lead}</span>
            <span className="jb-rail-text" aria-hidden="true">
              <strong>{item.title}</strong>
              {item.detail && <span>{item.detail}</span>}
              {item.status && <span className="jb-rail-status" data-tone={item.status.tone}>{item.status.text}</span>}
            </span>
            {item.marks && <span className="jb-marks" aria-hidden="true">
              {item.marks.map(({ mark, label: text }, index) => <span key={index} className="jb-mark" data-mark={mark} title={text} />)}
            </span>}
          </button>
        </li>;
      })}
    </ol>
    {footer && <div className="jb-rail-foot">{footer}</div>}
  </nav>;
}

/** "Add day" at the foot of the days rail. */
export function RailAdd({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return <Button size="sm" variant="ghost" leadingIcon="plus" disabled={disabled} onClick={onClick}>{label}</Button>;
}
