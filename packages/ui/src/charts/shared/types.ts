/** How chart values are written on axes, tooltips, legends and the data table. */
export type ChartValueFormat = "money" | "number" | "percent";

/** Plot height: sm 160px (rails, compact cards), md 240px (default), lg 320px (primary chart of a page). */
export type ChartHeight = "sm" | "md" | "lg";

/** One observation of a series. */
export interface ChartSeriesPoint {
  /**
   * Time series (LineChart/AreaChart): a period — "YYYY-MM" (month) or "YYYY-MM-DD" (day).
   * BarChart: the `id` of a category.
   */
  x: string;
  /** Value in the chart's `valueFormat` units: rupees for money, percentage points for percent (18.4 → "18.4%"). `null` = gap. */
  y: number | null;
}

/** A named series. Colour is assigned by position (1st series → --pt-color-chart-1 …), never by value. */
export interface ChartSeries {
  id: string;
  /** Legend, tooltip and data-table label, sentence case ("Revenue"). */
  label: string;
  points: ChartSeriesPoint[];
}
