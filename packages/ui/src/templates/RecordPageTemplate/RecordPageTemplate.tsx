import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface RecordPageTemplateProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** `<RecordHeader title meta actions />`. */
  header: ReactNode;
  /** Accessible inline status/alert text under the header ("Vendor saved as a draft…"). */
  banner?: ReactNode;
  /** `<TabBar />` with counts for the record's sections. */
  tabs?: ReactNode;
  /** Accessible name of the tab body, normally the active tab label ("Overview"). */
  contentLabel?: string;
  /** Tab body: `<RecordOverviewLayout />`, or a nested ListToolbar + DataTable + TableFooter. */
  children: ReactNode;
}

/** Record detail layout: header card → 12 → tabs → 20 → tab body. Owns every gap. */
export function RecordPageTemplate({ header, banner, tabs, contentLabel, children, className, ...rest }: RecordPageTemplateProps) {
  return (
    <div className={cx("pt-record-page", className)} data-template="record" {...rest}>
      <div className="pt-record-page__header" data-region="header">
        {header}
      </div>
      {banner != null && (
        <div className="pt-record-page__banner" data-region="banner">
          {banner}
        </div>
      )}
      {tabs != null && (
        <div className="pt-record-page__tabs" data-region="tabs">
          {tabs}
        </div>
      )}
      <section className="pt-record-page__content" data-region="content" aria-label={contentLabel}>
        {children}
      </section>
    </div>
  );
}
