// Barrel for the pricing area (rate cards): RateMatrix, SeasonHeader, SeasonLegend, PriceChip,
// RateVersionBar, plus the pure pricing helpers they share.
export { RateMatrix } from "./RateMatrix/RateMatrix";
export type { RateMatrixProps } from "./RateMatrix/RateMatrix";
export { SeasonHeader, SeasonLegend, describeBlackouts } from "./SeasonHeader/SeasonHeader";
export type { SeasonHeaderProps, SeasonLegendProps } from "./SeasonHeader/SeasonHeader";
export { PriceChip, priceTrend } from "./PriceChip/PriceChip";
export type { PriceChipProps, PriceChipTrend } from "./PriceChip/PriceChip";
export { RateVersionBar } from "./RateVersionBar/RateVersionBar";
export type { RateVersion, RateVersionBarProps } from "./RateVersionBar/RateVersionBar";
export {
  rateCellKey,
  sellOf,
  displayedAmount,
  marginPercent,
  changePercent,
  parseRateAmount,
  parseRatePaste,
  formatRatePaste,
  validateRateCell,
  validateRateMatrix,
  changedRateKeys,
  countPricedCells,
  nightsIn,
} from "./model";
export type {
  SeasonTone,
  RateDateRange,
  RateBlackout,
  RateSeason,
  RateMatrixColumn,
  RateMatrixGroup,
  RateMatrixRow,
  RateCellValue,
  RateMatrixValues,
  RateDisplay,
  RateMatrixMode,
  RateCellPosition,
  RateIssue,
} from "./model";
export { MinorRateMatrix } from "./MinorRateMatrix/MinorRateMatrix";
export type { MinorRateMatrixProps } from "./MinorRateMatrix/MinorRateMatrix";
export type { MinorRateValue, MinorRateMatrixValues } from "./MinorRateMatrix/model";
