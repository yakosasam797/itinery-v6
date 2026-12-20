import { TimeSeriesChart } from "../shared/TimeSeriesChart";
import type { TimeSeriesChartProps } from "../shared/TimeSeriesChart";

export interface AreaChartProps extends TimeSeriesChartProps {
  /**
   * Stack series into a part-to-whole total (bookings by channel). Default false: series overlap
   * from zero with a soft fill (revenue vs cost). Stacked tooltips add a Total row.
   */
  stacked?: boolean;
}

/** Volume over time: money or counts that accumulate (revenue, bookings). Same data shape as LineChart. */
export function AreaChart({ stacked = false, ...props }: AreaChartProps) {
  return <TimeSeriesChart {...props} variant="area" stacked={stacked} componentName="AreaChart" />;
}
