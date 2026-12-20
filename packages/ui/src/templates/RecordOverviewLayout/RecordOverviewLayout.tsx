import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface RecordOverviewLayoutProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** `<SummaryStrip title items />`, full width; its rules bleed to the workspace edges. */
  summary?: ReactNode;
  /** Primary Panels (Profile, Recent activity), stacked. */
  main: ReactNode;
  /** Secondary Panels (Contacts, Owner, Checklist), stacked in a 320–360px rail. */
  rail?: ReactNode;
}

/** Overview tab body: summary strip, then main (2fr) + rail columns; the rail stacks under 1000px. */
export function RecordOverviewLayout({ summary, main, rail, className, ...rest }: RecordOverviewLayoutProps) {
  return (
    <div className={cx("pt-record-overview", className)} data-template="record-overview" {...rest}>
      {summary != null && (
        <div className="pt-record-overview__summary" data-region="summary">
          {summary}
        </div>
      )}
      <div className={cx("pt-record-overview__columns", rail == null && "pt-record-overview__columns--single")}>
        <div className="pt-record-overview__main" data-region="main">
          {main}
        </div>
        {rail != null && (
          <aside className="pt-record-overview__rail" data-region="rail">
            {rail}
          </aside>
        )}
      </div>
    </div>
  );
}
