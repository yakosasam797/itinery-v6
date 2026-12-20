import { createFormatters } from "@paryatech/format";
import { StatusChip, Tooltip } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import type { StatusTone } from "../../primitives";
import { cx } from "../../utils/cx";
import { civilDaysBetween, workspaceToday } from "../shared/dates";

const fmt = createFormatters();

interface SignalBase {
  className?: string;
  appearance?: "default" | "card";
}

/** Due / follow-up date: overdue → danger, today or tomorrow → warning, later → neutral. */
export interface KanbanDueSignalProps extends SignalBase {
  kind: "due";
  /** YYYY-MM-DD. */
  date: string;
  /** Verb for the date, e.g. "Follow up", "Vouchers due". Default "Due". */
  label?: string;
  /** Workspace today (YYYY-MM-DD). Defaults to today in Asia/Kolkata. */
  today?: string;
  /** Short text for compact cards: "2d late", "Today", "1 Oct". */
  compact?: boolean;
  /** Absolute date copy only; relative labels, classification and appearance stay unchanged. */
  formatDate?: (value: string, style: "date" | "dayMonth") => string;
}

/** Time in the current stage ("rotting"): warnAfter days → warning, dangerAfter days → danger. */
export interface KanbanAgeSignalProps extends SignalBase {
  kind: "age";
  /** YYYY-MM-DD the record entered its stage. */
  since: string;
  today?: string;
  /** Default 7. */
  warnAfter?: number;
  /** Default 14. */
  dangerAfter?: number;
}

/** A named state flag, e.g. "Awaiting confirm" (warning). Not for domain statuses → StatusBadge. */
export interface KanbanFlagSignalProps extends SignalBase {
  kind: "flag";
  tone: StatusTone;
  label: string;
  /** Longer tooltip / screen-reader text. */
  description?: string;
}

export type KanbanSignalProps = KanbanDueSignalProps | KanbanAgeSignalProps | KanbanFlagSignalProps;

export interface KanbanSignalText {
  tone: StatusTone;
  /** Short chip text. */
  text: string;
  /** Full sentence for the tooltip and screen readers. */
  full: string;
}

const plural = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`;

/** Pure: the tone and copy a signal renders (exported for tables and previews that show the same signal as text). */
export function describeKanbanSignal(props: KanbanSignalProps): KanbanSignalText {
  if (props.kind === "flag") return { tone: props.tone, text: props.label, full: props.description ?? props.label };
  const today = props.today ?? workspaceToday();
  if (props.kind === "age") {
    const days = Math.max(0, civilDaysBetween(props.since, today));
    const tone: StatusTone = days >= (props.dangerAfter ?? 14) ? "danger" : days >= (props.warnAfter ?? 7) ? "warning" : "neutral";
    return {
      tone,
      text: days === 0 ? "New today" : `${days}d in stage`,
      full: days === 0 ? "Entered this stage today" : `In this stage for ${plural(days, "day", "days")}, since ${fmt.date(props.since)}`,
    };
  }
  const verb = props.label ?? "Due";
  const days = civilDaysBetween(today, props.date);
  const dateText = (style: "date" | "dayMonth") => {
    const fallback = style === "date" ? fmt.date(props.date) : fmt.dayMonth(props.date);
    try { return props.formatDate?.(props.date, style) ?? fallback; } catch { return fallback; }
  };
  const when = `${verb} ${dateText("date")}`;
  if (days < 0) {
    const late = -days;
    return { tone: "danger", text: props.compact ? `${late}d late` : `Overdue ${late}d`, full: `${when}, overdue by ${plural(late, "day", "days")}` };
  }
  if (days === 0) return { tone: "warning", text: props.compact ? "Today" : `${verb} today`, full: `${when} (today)` };
  if (days === 1) return { tone: "warning", text: props.compact ? "Tomorrow" : `${verb} tomorrow`, full: `${when} (tomorrow)` };
  return { tone: "neutral", text: props.compact ? dateText("dayMonth") : `${verb} ${dateText("dayMonth")}`, full: when };
}

/**
 * Time chip for board cards and previews: due / follow-up dates, time in stage, or a named flag.
 * StatusChip (sm, no dot) + tooltip with the full date; screen readers get the full sentence.
 */
export function KanbanSignal(props: KanbanSignalProps) {
  const { tone, text, full } = describeKanbanSignal(props);
  if (props.appearance === "card") {
    const overdue = props.kind === "due" && tone === "danger";
    const visibleText = overdue ? "Overdue" : text;
    return <Tooltip content={full}><span className={cx("pt-kanban-signal", "pt-kanban-signal--card", props.className)} data-kind={props.kind} data-tone={tone} data-overdue={overdue || undefined}>
      <span aria-hidden="true">{visibleText}</span><VisuallyHidden>{full}</VisuallyHidden>
    </span></Tooltip>;
  }
  return (
    <Tooltip content={full === text ? null : full}>
      <StatusChip tone={tone} dot={false} size="sm" tabIndex={-1} className={cx("pt-kanban-signal", props.className)} data-kind={props.kind}>
        <span aria-hidden="true">{text}</span>
        <VisuallyHidden>{full}</VisuallyHidden>
      </StatusChip>
    </Tooltip>
  );
}
