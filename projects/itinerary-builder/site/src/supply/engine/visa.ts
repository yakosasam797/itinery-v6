import { dateLabel, periodConflicts, resolvePeriod } from "../dates";
import type { AgeCategory, Amount, RateCardFor, VisaFee } from "../types";
import {
  normalize,
  partySize,
  quoteContext,
  validParty,
  type QuoteContext,
} from "./shared";
import type { QuoteResult, VisaRequest } from "./types";

export function quoteVisa(
  card: RateCardFor<"visa">,
  request: VisaRequest,
): QuoteResult {
  const quote = quoteContext(card, request);
  const date = request.applicationDate ?? request.date;
  if (!quote.canPrice || !quote.dates([date])) return quote.result();
  const product = card.pricing.products.find(
    (row) => row.id === request.productId,
  );
  if (!product || !validParty(request.party)) {
    quote.blockers.push(
      "Choose a visa product and enter a valid applicant party.",
    );
    return quote.result();
  }
  const nationality = normalize(request.nationality ?? "");
  const country = normalize(request.applicationCountry ?? "");
  if (
    product.nationalities?.length &&
    !product.nationalities.some((value) => normalize(value) === nationality)
  ) {
    quote.blockers.push(
      "This visa rate requires an eligible passport nationality (" +
        product.nationalities.join(", ") +
        ").",
    );
  }
  if (
    product.applicationCountries?.length &&
    !product.applicationCountries.some((value) => normalize(value) === country)
  ) {
    quote.blockers.push(
      "This visa rate requires an eligible application country (" +
        product.applicationCountries.join(", ") +
        ").",
    );
  }
  const conflicts = periodConflicts(product.periods);
  if (conflicts.length) {
    quote.blockers.push(...conflicts);
    return quote.result();
  }
  const period = resolvePeriod(product.periods, date);
  if (!period) {
    quote.blockers.push("No visa fee period covers " + dateLabel(date) + ".");
    return quote.result();
  }
  if (!period.fees.length)
    quote.blockers.push("Add the required fees for " + product.name + ".");
  for (const fee of period.fees) addFee(quote, request, date, period.name, fee);
  const processing = request.processing ?? product.processing;
  if (processing !== product.processing) {
    if (processing !== "express" || !period.expressSupplement) {
      quote.blockers.push(
        "This fee period does not have a rate for the requested processing speed.",
      );
    } else
      addFee(quote, request, date, period.name, period.expressSupplement, true);
  }
  return quote.result();
}

function addFee(
  quote: QuoteContext,
  request: VisaRequest,
  date: string,
  period: string,
  fee: VisaFee,
  express = false,
) {
  if (
    fee.onRequest &&
    !(express && request.expressConfirmed) &&
    !request.confirmedFees?.includes(fee.id)
  )
    quote.onRequest(fee.name + " needs supplier confirmation.");
  const add = (
    quantity: number,
    amount: Amount | undefined,
    category?: AgeCategory | "all",
    travellerIds?: string[],
  ) => {
    quote.add(
      fee.name + (category && category !== "all" ? " · " + category : ""),
      quantity,
      fee.unit,
      amount,
      {
        date,
        season: period,
        taxScope: fee.role,
        tax: fee.tax,
        role: fee.role,
        category,
        travellerIds,
        basis: period + " · " + fee.role + " fee",
        missing:
          "Missing " +
          fee.name.toLowerCase() +
          (category && category !== "all"
            ? " for " + category + " applicants"
            : "") +
          " in " +
          period +
          " on " +
          dateLabel(date) +
          ".",
      },
    );
  };
  const { amount } = fee;
  const ids = request.party.travellerIds;
  const applicants = ids && Object.values(ids).flat();
  if (fee.unit === "case") {
    add(1, typeof amount === "object" && amount !== null ? amount.all : amount, undefined, applicants);
  } else if (typeof amount === "number" || amount === null) {
    add(partySize(request.party), amount, "all", applicants);
  } else {
    const counts = {
      adult: request.party.adults,
      child: request.party.children.length,
      infant: request.party.infants,
    };
    let all = 0;
    const remaining: string[] = [];
    for (const category of ["adult", "child", "infant"] as const) {
      if (amount[category] === undefined && amount.all !== undefined) {
        all += counts[category];
        remaining.push(...(ids?.[category] ?? []));
      } else add(counts[category], amount[category], category, ids?.[category]);
    }
    add(all, amount.all, "all", ids ? remaining : undefined);
  }
}
