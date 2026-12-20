// Pricing vocabulary and pure helpers shared by RateMatrix, SeasonHeader, SeasonLegend,
// PriceChip and RateVersionBar. Money is in major units (rupees). Dates are civil
// "YYYY-MM-DD" strings. Nothing here formats for display — see ./format.ts.
import type { IconName } from "../icons";

/** Season intensity. Drives the season swatch only (peak → danger hue … low → neutral). */
export type SeasonTone = "peak" | "high" | "shoulder" | "low";

export interface RateDateRange {
  /** Civil date, inclusive. */
  from: string;
  /** Civil date, inclusive. */
  to: string;
}

export interface RateBlackout extends RateDateRange {
  /** Why the dates are closed, e.g. "Nehru Trophy Boat Race". */
  reason?: string;
}

export interface RateSeason {
  id: string;
  /** "Peak", "High", "Monsoon". */
  name: string;
  /** One or more inclusive date ranges. Omit for columns that are not date-bound. */
  ranges?: RateDateRange[];
  /** Dates inside the season where the contracted rate does not apply (stop-sale / on request). */
  blackouts?: RateBlackout[];
  tone?: SeasonTone;
  /** Short rule, e.g. "Overrides High". Shown in SeasonLegend. */
  note?: string;
}

/** A sub-column inside a season: a meal plan (CP/MAP/AP), an occupancy (Single/Double) or a trip type. */
export interface RateMatrixColumn {
  id: string;
  /** Short header, e.g. "CP", "Double", "One way". */
  label: string;
  /** Longer meaning, e.g. "Breakfast". Shown next to the label and in the accessible name. */
  description?: string;
}

/** A column group: a season plus its sub-columns. */
export interface RateMatrixGroup extends RateSeason {
  columns: RateMatrixColumn[];
}

export interface RateMatrixRow {
  id: string;
  /** "Deluxe Room", "Sedan (Dzire / Etios)", "Morning slot". */
  label: string;
  /** One line under the label: "Garden-facing · 28 sqm · max 3". */
  description?: string;
  icon?: IconName;
  /** Group header shown above the first row of each consecutive run, e.g. "Rooms", "Extra guests". */
  group?: string;
}

export interface RateCellValue {
  /** Contracted (net) cost. null = not priced. */
  cost: number | null;
  /** Selling price. Omitted → derived from `markupPercent` when the matrix shows sell. */
  sell?: number | null;
}

/** Cell values keyed by `rateCellKey(rowId, groupId, columnId)`. Missing key = not priced. */
export type RateMatrixValues = Readonly<Record<string, RateCellValue>>;

/** Which price the matrix shows and edits. Both are internal — never render on customer surfaces. */
export type RateDisplay = "cost" | "sell";

export type RateMatrixMode = "view" | "edit";

export interface RateCellPosition {
  rowId: string;
  groupId: string;
  columnId: string;
}

export interface RateIssue extends RateCellPosition {
  key: string;
  level: "error" | "warning";
  message: string;
}

export const rateCellKey = (rowId: string, groupId: string, columnId: string): string => `${rowId}|${groupId}|${columnId}`;

/** Flattened value columns in display order. */
export function flattenColumns(groups: readonly RateMatrixGroup[]): { group: RateMatrixGroup; column: RateMatrixColumn; groupIndex: number; first: boolean }[] {
  return groups.flatMap((group, groupIndex) => group.columns.map((column, i) => ({ group, column, groupIndex, first: i === 0 })));
}

/** Sell price: explicit `sell`, else cost + markup (rounded to the rupee), else null. */
export function sellOf(cell: RateCellValue | undefined, markupPercent?: number): number | null {
  if (!cell) return null;
  if (cell.sell !== undefined) return cell.sell;
  if (cell.cost == null || markupPercent == null) return null;
  return Math.round(cell.cost * (1 + markupPercent / 100));
}

/** The number the matrix shows for `display`. */
export function displayedAmount(cell: RateCellValue | undefined, display: RateDisplay, markupPercent?: number): number | null {
  if (!cell) return null;
  return display === "cost" ? cell.cost : sellOf(cell, markupPercent);
}

/** Margin on sell, in percent (one decimal). null when either side is missing or sell is 0. */
export function marginPercent(cost: number | null, sell: number | null): number | null {
  if (cost == null || sell == null || sell === 0) return null;
  return Math.round(((sell - cost) / sell) * 1000) / 10;
}

/** Change from `previous` to `value`, in percent (one decimal). null without a usable previous. */
export function changePercent(value: number | null, previous: number | null | undefined): number | null {
  if (value == null || previous == null || previous === 0) return null;
  return Math.round(((value - previous) / previous) * 1000) / 10;
}

/**
 * Parses one typed or pasted amount. Accepts "5200", "5,200", "₹ 5,200.50", "Rs. 5200", "INR 5200".
 * Blank, "-", "—" and "–" clear the cell (null). Anything else is invalid (undefined).
 * Negative numbers parse (validation reports them) so a paste never silently drops a value.
 */
export function parseRateAmount(input: string): number | null | undefined {
  const text = input.trim();
  if (text === "" || text === "-" || text === "—" || text === "–") return null;
  const cleaned = text.replace(/^(?:₹|rs\.?|inr)\s*/i, "").replace(/[,\s]/g, "").replace(/^(-)?(?:₹|rs\.?|inr)/i, "$1");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(cleaned)) return undefined;
  return Number(cleaned);
}

/**
 * Splits spreadsheet clipboard text (tab-separated columns, newline-separated rows) into a
 * rectangle of raw strings. A single trailing newline (Excel/Sheets add one) is dropped.
 */
export function parseRatePaste(text: string): string[][] {
  const normalised = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  if (normalised === "") return [];
  return normalised.split("\n").map((line) => line.split("\t"));
}

/** Tab-separated text for the clipboard. null → empty string. */
export function formatRatePaste(rows: (number | null)[][]): string {
  return rows.map((row) => row.map((v) => (v == null ? "" : String(v))).join("\t")).join("\n");
}

/**
 * Issues for one cell:
 *   error   — a negative amount (cost or sell).
 *   warning — sell below cost (loss-making), only checked when the matrix shows sell.
 */
export function validateRateCell(cell: RateCellValue | undefined, display: RateDisplay = "cost", markupPercent?: number): Omit<RateIssue, keyof RateCellPosition | "key">[] {
  if (!cell) return [];
  const issues: Omit<RateIssue, keyof RateCellPosition | "key">[] = [];
  const sell = sellOf(cell, markupPercent);
  if (cell.cost != null && cell.cost < 0) issues.push({ level: "error", message: "Cost cannot be negative" });
  // Only an explicit sell can be wrong on its own; a derived sell follows its cost.
  if (cell.sell != null && cell.sell < 0) issues.push({ level: "error", message: "Sell cannot be negative" });
  if (display === "sell" && cell.cost != null && sell != null && sell >= 0 && cell.cost >= 0 && sell < cell.cost) {
    issues.push({ level: "warning", message: "Sell is below cost" });
  }
  return issues;
}

/** Every issue in the matrix, in display order (rows top to bottom, columns left to right). */
export function validateRateMatrix(
  rows: readonly RateMatrixRow[],
  groups: readonly RateMatrixGroup[],
  values: RateMatrixValues,
  options: { display?: RateDisplay; markupPercent?: number } = {},
): RateIssue[] {
  const columns = flattenColumns(groups);
  const out: RateIssue[] = [];
  for (const row of rows) {
    for (const { group, column } of columns) {
      const key = rateCellKey(row.id, group.id, column.id);
      for (const issue of validateRateCell(values[key], options.display, options.markupPercent)) {
        out.push({ ...issue, key, rowId: row.id, groupId: group.id, columnId: column.id });
      }
    }
  }
  return out;
}

/** Keys whose displayed amount differs between `values` and `baseline`. */
export function changedRateKeys(values: RateMatrixValues, baseline: RateMatrixValues): string[] {
  const keys = new Set([...Object.keys(values), ...Object.keys(baseline)]);
  const out: string[] = [];
  for (const key of keys) {
    const a = values[key];
    const b = baseline[key];
    if ((a?.cost ?? null) !== (b?.cost ?? null) || a?.sell !== b?.sell) out.push(key);
  }
  return out;
}

/** Number of priced cells (displayed amount not null). */
export function countPricedCells(rows: readonly RateMatrixRow[], groups: readonly RateMatrixGroup[], values: RateMatrixValues, display: RateDisplay = "cost", markupPercent?: number): number {
  let n = 0;
  for (const row of rows) for (const { group, column } of flattenColumns(groups)) {
    if (displayedAmount(values[rateCellKey(row.id, group.id, column.id)], display, markupPercent) != null) n++;
  }
  return n;
}

/** Nights in a set of inclusive civil ranges (for legends: "96 nights"). */
export function nightsIn(ranges: readonly RateDateRange[] = []): number {
  const day = 86_400_000;
  return ranges.reduce((sum, r) => sum + Math.max(0, Math.round((Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / day) + 1), 0);
}
