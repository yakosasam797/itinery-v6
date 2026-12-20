import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface DashboardPageTemplateProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** `<PageHeader title="Home" actions />`. */
  header: ReactNode;
  /** KPI row: `<SummaryStrip items columns={4} />` (bleeds to the workspace edges). */
  kpis?: ReactNode;
  /** Primary Panels (work queues, recent bookings), stacked. */
  main: ReactNode;
  /** Secondary Panels (tasks, activity), stacked. */
  rail?: ReactNode;
}

/** Dashboard layout: header → 16 → KPIs → 20 → [main 2fr | rail 1fr], stacked under 1000px. */
export function DashboardPageTemplate({ header, kpis, main, rail, className, ...rest }: DashboardPageTemplateProps) {
  return (
    <div className={cx("pt-dashboard-page", className)} data-template="dashboard" {...rest}>
      <div className="pt-dashboard-page__header" data-region="header">
        {header}
      </div>
      {kpis != null && (
        <div className="pt-dashboard-page__kpis" data-region="kpis">
          {kpis}
        </div>
      )}
      <div className={cx("pt-dashboard-page__columns", rail == null && "pt-dashboard-page__columns--single")}>
        <div className="pt-dashboard-page__main" data-region="main">
          {main}
        </div>
        {rail != null && (
          <aside className="pt-dashboard-page__rail" data-region="rail">
            {rail}
          </aside>
        )}
      </div>
    </div>
  );
}
