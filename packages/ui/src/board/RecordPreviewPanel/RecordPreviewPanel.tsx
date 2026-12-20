import { useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { IdChip, TextLink, useHeadingLevel } from "../../primitives";
import { Sheet } from "../../overlays";
import type { SheetSize } from "../../overlays";
import { cx } from "../../utils/cx";

export interface RecordPreviewPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Record title (the drawer's h2), e.g. the query title. */
  title: string;
  /** Mono reference with copy, e.g. "QRY-2118". */
  reference?: string;
  /** What the reference is: "Query reference". */
  referenceLabel?: string;
  /** Stage or status: <StageLabel/> or <StatusBadge/>. */
  status?: ReactNode;
  /** One more identity item after the status, e.g. <QueryTypeLabel/>. */
  meta?: ReactNode;
  /** "Open full record" link at the end of the identity row (navigate to the record page). */
  onOpenRecord?: () => void;
  /** Default "Open full record". */
  openRecordLabel?: string;
  /** Quick actions in the drawer footer, right aligned: secondary actions, then ≤ 1 primary last. */
  actions?: ReactNode;
  /** md 640px (default) · sm 480px. Full width below 640px. */
  size?: SheetSize;
  /** <RecordPreviewSection/>s: summary facts, people, activity. */
  children: ReactNode;
  className?: string;
}

/**
 * Preview a record from a collection without leaving it: a right-edge drawer (Sheet: scrim, focus trap,
 * Escape/close, focus returns to the card or row that opened it) with the record's identity row
 * (IdChip, status, "Open full record"), summary sections and quick actions in the footer.
 * Used by board pages (KanbanBoard onSelect) and list pages (DataTable onRowClick + activeRowId).
 */
export function RecordPreviewPanel({
  open,
  onOpenChange,
  title,
  reference,
  referenceLabel = "Reference",
  status,
  meta,
  onOpenRecord,
  openRecordLabel = "Open full record",
  actions,
  size = "md",
  children,
  className,
}: RecordPreviewPanelProps) {
  const identity = reference || status || meta || onOpenRecord;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      size={size}
      className={cx("pt-record-preview", className)}
      footer={actions ? <div className="pt-record-preview__actions">{actions}</div> : undefined}
    >
      <div className="pt-record-preview__body">
        {identity ? (
          <div className="pt-record-preview__identity">
            {reference ? <IdChip value={reference} label={referenceLabel} /> : null}
            {status ? <span className="pt-record-preview__status">{status}</span> : null}
            {meta ? <span className="pt-record-preview__meta">{meta}</span> : null}
            {onOpenRecord ? (
              <span className="pt-record-preview__open">
                <TextLink onClick={onOpenRecord}>{openRecordLabel}</TextLink>
              </span>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </Sheet>
  );
}

export interface RecordPreviewSectionProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children"> {
  /** Section heading (h3 inside the drawer). */
  title: string;
  /** One trailing control, e.g. a ghost "Edit" Button or IconButton. */
  actions?: ReactNode;
  /** Let an ItemList / ActivityTimeline run edge to edge of the drawer (rows keep their own gutter). */
  flush?: boolean;
  children: ReactNode;
}

/** Titled block inside RecordPreviewPanel: Summary, Customer, Travellers, Activity. */
export function RecordPreviewSection({ title, actions, flush = false, className, children, ...rest }: RecordPreviewSectionProps) {
  const id = useId();
  const level = useHeadingLevel(3);
  const Heading = `h${level}` as "h3";
  return (
    <section className={cx("pt-record-preview__section", flush && "pt-record-preview__section--flush", className)} aria-labelledby={id} {...rest}>
      <header className="pt-record-preview__section-head">
        <Heading id={id} className="pt-record-preview__section-title">
          {title}
        </Heading>
        {actions ? <span className="pt-record-preview__section-actions">{actions}</span> : null}
      </header>
      <div className="pt-record-preview__section-body">{children}</div>
    </section>
  );
}
