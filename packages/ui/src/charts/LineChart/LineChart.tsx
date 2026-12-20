import { TimeSeriesChart } from "../shared/TimeSeriesChart";
import type { TimeSeriesChartProps } from "../shared/TimeSeriesChart";

export type LineChartProps = TimeSeriesChartProps;

/**
 * Trend of one or more series over time (months or days). Values are compared by position,
 * not area: use it for rates and comparisons that do not add up (conversion %, average fare).
 * Hover/keyboard shows every series at the focused period; exact values are in a screen-reader table.
 */
export function LineChart(props: LineChartProps) {
  return <TimeSeriesChart {...props} variant="line" componentName="LineChart" />;
}
