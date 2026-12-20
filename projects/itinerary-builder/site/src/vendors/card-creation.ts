import {
  defaultTaxFor,
  type ActivityRate,
  type Amount,
  type DateRange,
  type RateCard,
  type RateCardSnapshot,
  type StayPricing,
  type TransportMethod,
  type TransportPricing,
  type VisaFee,
} from "../supply";
import type { OptionDetails, VisaProductDetails } from "./ExperienceSupplierFields";
import { matrices, matrixCells } from "./matrix-model";
import {
  civil,
  countryCode,
  newId,
  nextCode,
  nextYear,
  ordinal,
  today,
  yearLabel,
  type EditorCard,
  type SupplierDetails,
} from "./model";

export function validDates(range: { from?: string; to?: string }): range is DateRange {
  return Boolean(
    range.from &&
    range.to &&
    Number.isFinite(ordinal(range.from)) &&
    Number.isFinite(ordinal(range.to)) &&
    civil(ordinal(range.from)) === range.from &&
    civil(ordinal(range.to)) === range.to &&
    range.from <= range.to,
  );
}

export function defaultValidity(fiscal: boolean): DateRange {
  const now = today();
  const year = Number(now.slice(0, 4)) - (fiscal && now.slice(5) < "04-01" ? 1 : 0);
  return fiscal
    ? { from: year + "-04-01", to: year + 1 + "-03-31" }
    : { from: year + "-01-01", to: year + "-12-31" };
}

const guestRates = (supplier: SupplierDetails): StayPricing["guestRules"] => {
  const adult = supplier.adultAge ?? 12;
  const child = supplier.childFrom ?? 6;
  const childTo = supplier.childTo ?? 11;
  const infant = supplier.infantAge ?? 1;
  return [
    { id: newId(), category: "adult", minAge: adult, bed: "extra-bed", amount: null },
    { id: newId(), category: "child", minAge: child, maxAge: childTo, bed: "extra-bed", amount: null },
    { id: newId(), category: "child", minAge: child, maxAge: childTo, bed: "no-bed", amount: null },
    ...(infant + 1 < child
      ? [
          {
            id: newId(),
            category: "child",
            minAge: infant + 1,
            maxAge: child - 1,
            bed: "existing-bed",
            amount: 0,
          } as const,
        ]
      : []),
    { id: newId(), category: "infant", minAge: 0, maxAge: infant, bed: "cot", amount: 0 },
  ];
};

function activityRates(option: OptionDetails): ActivityRate[] {
  if (option.method === "group")
    return [
      {
        id: newId(),
        method: "group",
        minGroup: option.minParticipants,
        maxGroup: option.maxParticipants,
        amount: null,
      },
    ];
  if (option.method === "unit")
    return [{ id: newId(), method: "unit", unit: option.unit || "session", basis: "session", amount: null }];
  const ageBands = [
    { category: "adult", minAge: 12, maxAge: 120 },
    { category: "child", minAge: 6, maxAge: 11 },
    { category: "child", minAge: 2, maxAge: 5 },
    { category: "infant", minAge: 0, maxAge: 1 },
  ] as const;
  return ageBands
    .filter(({ maxAge }) => maxAge >= (option.minAge ?? 0))
    .map(({ category, minAge, maxAge }) => ({
      id: newId(),
      method: "person",
      category,
      minAge: Math.max(minAge, option.minAge ?? 0),
      maxAge,
      amount: category === "infant" ? 0 : null,
    }));
}
export function standardFees(): VisaFee[] {
  return (
    [
      ["government", "Embassy fee"],
      ["centre", "Visa centre fee"],
      ["service", "Service fee"],
      ["biometrics", "Biometrics"],
    ] as const
  ).map(([role, name]) => ({ id: role, role, name, unit: "applicant", amount: null }));
}

export function emptyCard(
  supplier: SupplierDetails,
  vendorId: string,
  billingCountry: string,
  range: DateRange,
  currency: string,
  allCards: RateCard[],
  method: TransportMethod,
): RateCardSnapshot {
  const label = yearLabel(range.from, range.to);
  const base = {
    id: newId(),
    code: nextCode(
      "RC-" + range.from.slice(0, 4) + "-",
      allCards.map((card) => card.code),
    ),
    vendorId,
    supplierId: supplier.id,
    name: supplier.name + " " + label,
    currency,
    yearLabel: label,
    validFrom: range.from,
    validTo: range.to,
    tax: countryCode(billingCountry) === "IN" ? defaultTaxFor(supplier.kind) : { mode: "exempt" as const },
    markupPercent: 15,
    notes: "",
    source: { reference: "Entered in the vendor workspace", confirmed: true },
  };
  switch (supplier.kind) {
    case "stay":
      return {
        ...base,
        kind: "stay",
        pricing: {
          kind: "stay",
          roomTypes: supplier.roomTypes,
          mealPlans: supplier.mealPlans,
          seasons: [{ id: newId(), name: "All year", ranges: [range] }],
          prices: {},
          guestRules: guestRates(supplier),
          minimumNights: [],
          supplements: [],
        },
      };
    case "activity":
      return {
        ...base,
        kind: "activity",
        pricing: {
          kind: "activity",
          options: supplier.options.map((option) => ({ ...option, rates: activityRates(option) })),
        },
      };
    case "visa":
      return {
        ...base,
        kind: "visa",
        pricing: {
          kind: "visa",
          products: supplier.products.map((product: VisaProductDetails) => ({
            ...product,
            periods: [
              {
                id: newId(),
                name: "Current fees",
                ranges: [range],
                fees: standardFees(),
                expressSupplement: product.expressDays
                  ? {
                      id: "express",
                      name: "Express processing",
                      role: "service",
                      unit: "applicant",
                      amount: null,
                      onRequest: true,
                    }
                  : undefined,
              },
            ],
          })),
        },
      };
    case "transport": {
      const common = {
        kind: "transport" as const,
        vehicles: supplier.vehicles,
        charges: [],
        coverageAreas: supplier.serviceAreas,
      };
      let pricing: TransportPricing;
      switch (method) {
        case "fixed-transfer":
          pricing = { ...common, method, routes: [] };
          break;
        case "local-package":
          pricing = { ...common, method, packages: [], excessRates: {}, excessRule: "both" };
          break;
        case "outstation-km":
          pricing = {
            ...common,
            method,
            rates: Object.fromEntries(
              supplier.vehicles.map(({ id }) => [
                id,
                { ratePerKm: null, minKmPerDay: 250, driverPerDay: null },
              ]),
            ),
            minimumRule: "pooled",
            garageKm: 0,
            emptyReturnKm: 0,
          };
          break;
        case "daily-hire":
          pricing = {
            ...common,
            method,
            rates: Object.fromEntries(
              supplier.vehicles.map(({ id }) => [
                id,
                { pricePerDay: null, includedKmPerDay: 80, includedHoursPerDay: 8 },
              ]),
            ),
            excessRates: {},
            excessRule: "both",
            carryUnusedKm: false,
            carryUnusedHours: false,
          };
          break;
      }
      return { ...base, kind: "transport", pricing };
    }
  }
}

function shiftRanges<T extends DateRange>(
  rows: T[],
  offset: number,
  range: DateRange,
  byCalendarYear: boolean,
): T[] {
  return rows.flatMap((row) => {
    const shift = (date: string) => (byCalendarYear ? nextYear(date) : civil(ordinal(date) + offset));
    const from = shift(row.from),
      to = shift(row.to);
    if (to < range.from || from > range.to) return [];
    return [{ ...row, from: from < range.from ? range.from : from, to: to > range.to ? range.to : to }];
  });
}

export function makeCardCopy(
  source: EditorCard,
  range: DateRange,
  cards: RateCard[],
  percent: number | null,
  shift: boolean,
  calendarYear: boolean,
): RateCardSnapshot {
  const { revision, history: _history, ...copy } = structuredClone(source);
  const label = yearLabel(range.from, range.to);
  const result = {
    ...copy,
    id: newId(),
    code: nextCode(
      "RC-" + range.from.slice(0, 4) + "-",
      cards.map((card) => card.code),
    ),
    validFrom: range.from,
    validTo: range.to,
    yearLabel: label,
    draft: undefined,
    name: copy.name.includes(copy.yearLabel)
      ? copy.name.replace(copy.yearLabel, label)
      : copy.name + " " + label,
    clonedFrom: { cardId: source.id, revision },
  };
  const offset = ordinal(range.from) - ordinal(source.validFrom);
  const shiftDated = <T extends DateRange>(rows: T[]) => shiftRanges(rows, offset, range, calendarYear);
  const roundTo = result.currency === "IDR" ? 1000 : 10;
  const adjust = (value: Amount): Amount =>
    value === null || value === 0 || percent === null
      ? value
      : Math.round((value * (1 + percent / 100)) / roundTo) * roundTo;
  const { pricing } = result;
  if (pricing.availability) pricing.availability = shiftDated(pricing.availability);
  switch (pricing.kind) {
    case "stay":
      pricing.seasons.forEach((season) => {
        season.ranges = shift ? shiftDated(season.ranges) : [];
      });
      pricing.minimumNights = shiftDated(pricing.minimumNights);
      pricing.guestRules.forEach((rule) => {
        rule.amount = adjust(rule.amount);
      });
      pricing.supplements.forEach((row) => {
        row.amount = adjust(row.amount);
        if (row.ranges) row.ranges = shiftDated(row.ranges);
      });
      break;
    case "transport":
      pricing.charges.forEach((row) => {
        row.amount = adjust(row.amount);
      });
      break;
    case "activity":
      pricing.options.forEach((option) => {
        if (option.minCharge !== undefined) option.minCharge = adjust(option.minCharge);
        option.extras?.forEach((extra) => {
          extra.amount = adjust(extra.amount);
        });
      });
      break;
    case "visa": {
      const adjustFee = (fee: VisaFee): VisaFee => ({
        ...fee,
        amount:
          fee.amount !== null && typeof fee.amount === "object"
            ? Object.fromEntries(
                Object.entries(fee.amount).map(([category, amount]) => [category, adjust(amount)]),
              )
            : adjust(fee.amount),
      });
      pricing.products.forEach((product) =>
        product.periods.forEach((period) => {
          period.ranges = shift ? shiftDated(period.ranges) : [];
          period.fees = period.fees.map(adjustFee);
          if (period.expressSupplement) period.expressSupplement = adjustFee(period.expressSupplement);
        }),
      );
      break;
    }
  }
  if (percent !== null && pricing.kind !== "visa") {
    for (const matrix of matrices({ ...result, revision: 0, history: [] })) {
      const cells = matrixCells(matrix).map(({ row, group, column }) => ({
        row: row.id,
        group: group.id,
        column: column.id,
        amount: matrix.get(row.id, group.id, column.id),
      }));
      for (const cell of cells)
        if (cell.amount != null && cell.amount !== 0)
          matrix.set(cell.row, cell.group, cell.column, adjust(cell.amount));
    }
  }
  return result;
}
