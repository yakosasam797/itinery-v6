import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { cx } from "../../utils/cx";
import { formatLongRange, formatShortRange } from "../format";
import { nightsIn, type RateBlackout, type RateDateRange, type RateSeason, type SeasonTone } from "../model";

export interface SeasonHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** "Peak", "High", "Monsoon". */
  name: string;
  /** Inclusive civil date ranges, shown as mono chips ("20 Dec – 5 Jan"). */
  ranges?: RateDateRange[];
  /** Closed dates inside the season; shown as a count with the dates in the accessible text. */
  blackouts?: RateBlackout[];
  tone?: SeasonTone;
}

/** Accessible sentence for a set of blackouts: "Blackout: 8 Aug 2026 (Nehru Trophy Boat Race)". */
export function describeBlackouts(blackouts: readonly RateBlackout[] = []): string {
  if (blackouts.length === 0) return "";
  return `Blackout: ${blackouts.map((b) => `${formatLongRange(b)}${b.reason ? ` (${b.reason})` : ""}`).join("; ")}`;
}

/**
 * Season name with a tone swatch, its date-range chips and a blackout indicator. Used as the
 * column-group header of RateMatrix; non-interactive (details live in the accessible text).
 */
export function SeasonHeader({ name, ranges = [], blackouts = [], tone, className, ...rest }: SeasonHeaderProps) {
  const blackoutText = describeBlackouts(blackouts);
  return (
    <div className={cx("pt-season-header", className)} data-tone={tone} {...rest}>
      <span className="pt-season-header__name">
        {tone && <span className="pt-season-swatch" data-tone={tone} aria-hidden="true" />}
        <span className="pt-season-header__title">{name}</span>
      </span>
      {(ranges.length > 0 || blackouts.length > 0) && (
        <span className="pt-season-header__meta">
          {ranges.map((range) => (
            <span key={`${range.from}-${range.to}`} className="pt-season-header__range">
              <span aria-hidden="true">{formatShortRange(range)}</span>
              <VisuallyHidden>{formatLongRange(range)}</VisuallyHidden>
            </span>
          ))}
          {blackouts.length > 0 && (
            <span className="pt-season-header__blackout">
              <Icon name="ban" size="xs" />
              <span aria-hidden="true">{blackouts.length === 1 ? "1 blackout" : `${blackouts.length} blackouts`}</span>
              <VisuallyHidden>{blackoutText}</VisuallyHidden>
            </span>
          )}
        </span>
      )}
    </div>
  );
}

export interface SeasonLegendProps extends Omit<HTMLAttributes<HTMLUListElement>, "children"> {
  seasons: RateSeason[];
  /** Accessible name of the list. Default "Seasons". */
  "aria-label"?: string;
}

/**
 * Key for a rate card's seasons: swatch, name, every date range, night count, the season rule
 * ("Overrides High") and blackout dates with reasons. Sits under a RateMatrix (Panel footer).
 */
export function SeasonLegend({ seasons, className, "aria-label": ariaLabel = "Seasons", ...rest }: SeasonLegendProps) {
  return (
    <ul className={cx("pt-season-legend", className)} aria-label={ariaLabel} {...rest}>
      {seasons.map((season) => {
        const nights = nightsIn(season.ranges);
        return (
          <li key={season.id} className="pt-season-legend__item">
            <span className="pt-season-legend__head">
              {season.tone && <span className="pt-season-swatch" data-tone={season.tone} aria-hidden="true" />}
              <span className="pt-season-legend__name">{season.name}</span>
              {nights > 0 && <span className="pt-season-legend__nights">{nights === 1 ? "1 night" : `${nights} nights`}</span>}
            </span>
            <span className="pt-season-legend__detail">
              {(season.ranges ?? []).map((range) => formatShortRange(range)).join(", ")}
              {season.note && <span className="pt-season-legend__note"> · {season.note}</span>}
            </span>
            {(season.blackouts ?? []).map((b) => (
              <span key={`${b.from}-${b.to}`} className="pt-season-legend__blackout">
                <Icon name="ban" size="xs" />
                <span>
                  Blackout {formatShortRange(b)}
                  {b.reason && ` · ${b.reason}`}
                </span>
              </span>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
