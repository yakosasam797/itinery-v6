import { containsDate, dateLabel, isCivilDate, validRange } from "../dates";
import { taxFor } from "../tax";
import type { Amount, RateCard } from "../types";
import type { Party, QuoteLine, QuoteRequest, QuoteResult } from "./types";

export const positiveInt = (value: number): boolean =>
  Number.isSafeInteger(value) && value > 0;
export const natural = (value: number): boolean =>
  Number.isSafeInteger(value) && value >= 0;
export const nonnegative = (value: number | undefined): value is number =>
  value !== undefined && Number.isFinite(value) && value >= 0;
export const isAmount = (value: Amount | undefined): value is number =>
  value != null && natural(value);
export const partySize = ({ adults, children, infants }: Party): number =>
  adults + children.length + infants;

export function validParty(party: Party): boolean {
  return (
    natural(party.adults) &&
    natural(party.infants) &&
    positiveInt(partySize(party)) &&
    (party.adultAges === undefined ||
      (party.adultAges.length === party.adults &&
        party.adultAges.every((age) => nonnegative(age) && age <= 100))) &&
    party.children.every(
      ({ age }) => age === null || (nonnegative(age) && age <= 100),
    )
  );
}

export const normalize = (text: string): string =>
  text.trim().replace(/\s+/g, " ").toLowerCase();

type LineOptions = Omit<
  QuoteLine,
  "id" | "label" | "quantity" | "unit" | "unitAmount" | "amount"
> & {
  missing?: string;
};

export function quoteContext(card: RateCard, request: QuoteRequest) {
  const lines: QuoteLine[] = [];
  const blockers = [...(request.inputBlockers ?? [])];
  const warnings: string[] = [];
  let unavailable = false;
  let onRequest = false;
  const currencyMatches = request.currency === card.currency;
  if (!currencyMatches)
    blockers.push(
      "Rate card currency " +
        card.currency +
        " differs from proposal currency " +
        request.currency +
        ".",
    );
  if (request.kind !== card.kind)
    blockers.push("The selected pricing options do not match this rate card.");
  if (!card.source.confirmed) warnings.push("Supplier rates are unverified.");
  if (card.draft) {
    onRequest = true;
    warnings.push("This copied draft is awaiting supplier confirmation.");
  }

  return {
    lines,
    blockers,
    warnings,
    canPrice: currencyMatches && request.kind === card.kind,
    dates(dates: string[]) {
      const validity = { from: card.validFrom, to: card.validTo };
      if (!validRange(validity)) {
        blockers.push("The rate card has invalid validity dates.");
        return false;
      }
      if (!dates.length || dates.some((date) => !isCivilDate(date))) {
        blockers.push("Enter a valid service date.");
        return false;
      }
      const outside = dates.find((date) => !containsDate(validity, date));
      if (outside) {
        unavailable = true;
        blockers.push(
          "The card is outside its validity on " + dateLabel(outside) + ".",
        );
      }
      for (const window of card.pricing.availability ?? []) {
        if (!validRange(window)) {
          blockers.push("An availability window has invalid dates.");
          continue;
        }
        const date = dates.find((day) => containsDate(window, day));
        if (date === undefined) continue;
        const message =
          dateLabel(date) +
          " · " +
          (window.reason ||
            (window.treatment === "closed" ? "Closed" : "On request"));
        if (window.treatment === "closed") {
          unavailable = true;
          blockers.push(message);
        } else {
          onRequest = true;
          warnings.push(message);
        }
      }
      return !outside && !unavailable;
    },
    unavailable(message: string) {
      unavailable = true;
      blockers.push(message);
    },
    onRequest(message: string) {
      onRequest = true;
      warnings.push(message);
    },
    add(
      label: string,
      quantity: number,
      unit: string,
      unitAmount: Amount | undefined,
      options: LineOptions,
    ) {
      if (!nonnegative(quantity) || quantity === 0) return;
      const { missing, ...details } = options;
      const price = isAmount(unitAmount) ? unitAmount : null;
      const computed = price === null ? null : Math.round(quantity * price);
      const amount = isAmount(computed) ? computed : null;
      if (amount === null)
        blockers.push(missing ?? "Missing or invalid price for " + label + ".");
      lines.push({
        id: String(lines.length + 1),
        label,
        quantity,
        unit,
        unitAmount: price,
        amount,
        ...details,
      });
    },
    result(): QuoteResult {
      const subtotal = lines.reduce(
        (sum, line) =>
          sum + (line.paidBy === "customer" ? 0 : (line.amount ?? 0)),
        0,
      );
      const taxRows = lines.map((line) => {
        const row = taxFor(card.kind, line, card.tax);
        if (
          line.amount !== null &&
          line.amount > 0 &&
          row.ratePercent === null &&
          line.paidBy !== "customer"
        )
          blockers.push(
            "Confirm the GST rate for " +
              line.label +
              (line.date ? " on " + dateLabel(line.date) : "") +
              ".",
          );
        return row;
      });
      if (!nonnegative(card.markupPercent))
        blockers.push("Enter a valid card markup.");
      const status = unavailable
        ? "unavailable"
        : blockers.length
          ? "incomplete"
          : onRequest
            ? "on-request"
            : "priced";
      const total =
        status === "priced"
          ? subtotal + taxRows.reduce((sum, row) => sum + (row.added ?? 0), 0)
          : null;
      return {
        kind: card.kind,
        currency: card.currency,
        lines,
        subtotal,
        taxRows,
        total,
        status,
        sellEstimate: total === null ? null : total + Math.round((total * card.markupPercent) / 100),
        blockers: [...new Set(blockers)],
        warnings: [...new Set(warnings)],
        pinned: { cardId: card.id, revision: card.revision },
      };
    },
  };
}
export type QuoteContext = ReturnType<typeof quoteContext>;
