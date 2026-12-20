import { validRange } from "./dates";
import { natural, positiveInt } from "./engine/shared";
import type {
  RateCard,
  RateCardSnapshot,
  SupplyData,
  Supplier,
  Vendor,
  VendorSupplier,
} from "./types";

type Check = (value: unknown) => boolean;
type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);
const string = (value: unknown): value is string => typeof value === "string";
const nonempty: Check = (value) => string(value) && value.trim().length > 0;
const id: Check = (value) =>
  string(value) &&
  value.trim().length > 0 &&
  !Object.hasOwn(Object.prototype, value) &&
  value !== "prototype";
const bool: Check = (value) => typeof value === "boolean";
const number: Check = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const percent: Check = (value) =>
  typeof value === "number" && number(value) && value <= 100;
const integer: Check = (value) => typeof value === "number" && natural(value);
const positive: Check = (value) =>
  typeof value === "number" && positiveInt(value);
const nullable =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const oneOf =
  (...choices: string[]): Check =>
  (value) =>
    string(value) && choices.includes(value);
const array =
  (entry: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(entry);
const record =
  (entry: Check): Check =>
  (value) =>
    isRow(value) &&
    Object.entries(value).every(([key, item]) => id(key) && entry(item));
const shape =
  (fields: Record<string, Check>): Check =>
  (value) =>
    isRow(value) &&
    Object.entries(fields).every(([name, check]) => check(value[name]));
const either =
  (...checks: Check[]): Check =>
  (value) =>
    checks.some((check) => check(value));

const identity = { id, name: nonempty };
const kind = oneOf("stay", "transport", "activity", "visa");
const partyCategory = oneOf("adult", "child", "infant");
const role = oneOf("government", "centre", "service", "biometrics", "other");
const money = nullable(integer);
const range: Check = (value) =>
  isRow(value) &&
  string(value.from) &&
  string(value.to) &&
  validRange({ from: value.from, to: value.to });
const seasonFields = { ...identity, ranges: array(range) };
const availability = optional(
  array(
    (value) =>
      range(value) &&
      shape({ id, treatment: oneOf("closed", "on-request"), reason: string })(
        value,
      ),
  ),
);
const taxMode = oneOf("inclusive", "exclusive", "exempt");
const taxTreatment = shape({ mode: taxMode, ratePercent: optional(percent) });
const tax = shape({
  mode: taxMode,
  ratePercent: optional(percent),
  scopes: optional(record(taxTreatment)),
});
const rowTax = optional(taxTreatment);
const hasMinMax =
  (min: string, max: string): Check =>
  (value) =>
    isRow(value) &&
    (typeof value[min] !== "number" ||
      typeof value[max] !== "number" ||
      value[min] <= value[max]);
const distinctIds = (value: unknown[]): boolean =>
  new Set(value.map((row) => (isRow(row) ? row.id : undefined))).size ===
  value.length;
const rows =
  (entry: Check): Check =>
  (value) =>
    Array.isArray(value) && distinctIds(value) && value.every(entry);

const roomType: Check = (value) =>
  shape({
    ...identity,
    baseOccupancy: positive,
    maxOccupancy: positive,
    maxExtraBeds: integer,
    maxAdults: optional(positive),
    maxChildren: optional(integer),
  })(value) && hasMinMax("baseOccupancy", "maxOccupancy")(value);
const mealPlan = shape(identity);
const vehicle = shape({
  ...identity,
  seats: positive,
  bags: integer,
  airConditioned: bool,
  model: optional(string),
});
const activityOption: Check = (value) =>
  shape({
    ...identity,
    durationMinutes: optional(positive),
    minParticipants: positive,
    maxParticipants: positive,
  })(value) && hasMinMax("minParticipants", "maxParticipants")(value);
const visaProductFields = {
  ...identity,
  destination: nonempty,
  visaType: nonempty,
  entry: oneOf("single", "double", "multiple"),
  stayDays: positive,
  validityDays: optional(positive),
  processing: oneOf("standard", "express"),
  processingDays: optional(integer),
  nationalities: optional(array(nonempty)),
  applicationCountries: optional(array(nonempty)),
};

const vendor = shape({
  ...identity,
  code: nonempty,
  city: string,
  country: nonempty,
  regionsServed: array(string),
  contactName: string,
  phone: string,
  email: string,
  gstin: optional(string),
  categories: array(string),
  roles: array(kind),
});
export const isVendor = (value: unknown): value is Vendor => vendor(value);

const supplierBase = shape({
  ...identity,
  city: string,
  country: nonempty,
  location: string,
  description: string,
  inventoryItemIds: array(id),
});
const supplierChecks = {
  stay: shape({
    roomTypes: rows(roomType),
    mealPlans: rows(mealPlan),
    starRating: optional(number),
  }),
  transport: shape({ vehicles: rows(vehicle) }),
  activity: shape({ options: rows(activityOption) }),
  visa: shape({
    destination: nonempty,
    products: rows(shape(visaProductFields)),
    documentChecklist: array(string),
  }),
};
export function isSupplier(value: unknown): value is Supplier {
  return (
    isRow(value) &&
    string(value.kind) &&
    Object.hasOwn(supplierChecks, value.kind) &&
    supplierBase(value) &&
    supplierChecks[value.kind as keyof typeof supplierChecks](value)
  );
}

const vendorSupplier = shape({ id, vendorId: id, supplierId: id });
export const isLink = (value: unknown): value is VendorSupplier =>
  vendorSupplier(value);

const matrix = record(record(record(money)));
const stayPricing = shape({
  kind: oneOf("stay"),
  roomTypes: rows(roomType),
  mealPlans: rows(mealPlan),
  seasons: rows(shape(seasonFields)),
  prices: matrix,
  singleOccupancyPrices: optional(matrix),
  netRoomNightValues: optional(matrix),
  weekdayMultipliers: optional(record(number)),
  weekendUplifts: optional(record(record(money))),
  guestRules: rows(
    (value) =>
      shape({
        id,
        category: partyCategory,
        minAge: optional(number),
        maxAge: optional(number),
        amount: money,
        bed: oneOf("extra-bed", "no-bed", "existing-bed", "cot"),
        roomTypeId: optional(id),
        mealPlanId: optional(id),
        seasonId: optional(id),
        maxPerRoom: optional(integer),
      })(value) && hasMinMax("minAge", "maxAge")(value),
  ),
  minimumNights: array(
    (value) => range(value) && shape({ nights: positive })(value),
  ),
  availability,
  supplements: rows(
    shape({
      ...identity,
      amount: money,
      required: bool,
      ranges: optional(array(range)),
      cadence: optional(oneOf("once", "nightly")),
      unit: oneOf(
        "adult",
        "guest",
        "room",
        "night",
        "room-night",
        "stay",
        "vehicle",
        "item",
      ),
      onRequest: optional(bool),
      tax: rowTax,
    }),
  ),
});

const chargeTrigger = optional(
  either(
    shape({ kind: oneOf("night-pickup"), from: string, to: string }),
    shape({
      kind: oneOf("waiting-over"),
      minutes: number,
      incrementMinutes: positive,
    }),
    shape({ kind: oneOf("distance-over"), km: number }),
  ),
);
const transportBase = shape({
  kind: oneOf("transport"),
  vehicles: rows(vehicle),
  availability,
  coverageAreas: optional(array(nonempty)),
  billableDayMethod: optional(oneOf("calendar", "24-hour")),
  timezone: optional(nonempty),
  requiredChargeNames: optional(array(nonempty)),
  roundKmUp: optional(bool),
  charges: rows(
    shape({
      ...identity,
      unit: oneOf("hire", "vehicle", "day", "night", "hour", "km"),
      treatment: oneOf(
        "included",
        "fixed",
        "actual",
        "not-applicable",
        "unconfirmed",
      ),
      amount: money,
      paidBy: oneOf("agency", "customer"),
      collectedBy: optional(oneOf("supplier", "driver", "third-party")),
      routeIds: optional(array(id)),
      vehicleIds: optional(array(id)),
      trigger: chargeTrigger,
      tax: rowTax,
    }),
  ),
});
const excess = {
  excessRates: record(shape({ extraKm: money, extraHour: money })),
  excessRule: oneOf("both", "higher", "km-only", "hour-only"),
};
const transportMethods = either(
  shape({
    method: oneOf("fixed-transfer"),
    routes: rows(
      shape({ id, from: nonempty, to: nonempty, prices: record(money) }),
    ),
  }),
  shape({
    method: oneOf("local-package"),
    ...excess,
    packages: rows(
      shape({ ...identity, hours: number, km: number, prices: record(money) }),
    ),
  }),
  shape({
    method: oneOf("outstation-km"),
    garageKm: number,
    emptyReturnKm: number,
    minimumRule: oneOf("pooled", "daily", "none"),
    positioningTreatment: optional(oneOf("within-minimum", "after-minimum")),
    rates: record(
      shape({
        ratePerKm: money,
        minKmPerDay: nullable(number),
        driverPerDay: money,
      }),
    ),
  }),
  shape({
    method: oneOf("daily-hire"),
    ...excess,
    carryUnusedKm: bool,
    carryUnusedHours: bool,
    plannedUsageIncluded: optional(bool),
    weekdayMultipliers: optional(record(number)),
    rates: record(
      shape({
        pricePerDay: money,
        includedKmPerDay: nullable(number),
        includedHoursPerDay: nullable(number),
      }),
    ),
  }),
);
const transportPricing: Check = (value) =>
  transportBase(value) && transportMethods(value);

const activityRate: Check = (value) =>
  shape({ id, amount: money, onRequest: optional(bool) })(value) &&
  hasMinMax("minAge", "maxAge")(value) &&
  hasMinMax("minGroup", "maxGroup")(value) &&
  either(
    shape({
      method: oneOf("person"),
      category: either(partyCategory, oneOf("all")),
      minAge: optional(number),
      maxAge: optional(number),
      minGroup: optional(positive),
      maxGroup: optional(positive),
    }),
    shape({ method: oneOf("group"), minGroup: positive, maxGroup: positive }),
    shape({
      method: oneOf("unit"),
      unit: nonempty,
      basis: oneOf("session", "hour", "day"),
      capacityPerUnit: optional(positive),
    }),
  )(value);
const activityPricing = shape({
  kind: oneOf("activity"),
  availability,
  options: rows(
    (value) =>
      activityOption(value) &&
      shape({
        rates: rows(activityRate),
        minCharge: optional(money),
        extras: optional(
          rows(
            shape({
              ...identity,
              amount: money,
              unit: oneOf("person", "group", "unit"),
              required: optional(bool),
              onRequest: optional(bool),
              tax: rowTax,
            }),
          ),
        ),
      })(value),
  ),
});

const visaFee = shape({
  ...identity,
  role,
  unit: oneOf("applicant", "case"),
  onRequest: optional(bool),
  tax: rowTax,
  amount: either(
    money,
    shape({
      adult: optional(money),
      child: optional(money),
      infant: optional(money),
      all: optional(money),
    }),
  ),
});
const visaPricing = shape({
  kind: oneOf("visa"),
  availability,
  products: rows(
    shape({
      ...visaProductFields,
      periods: rows(
        shape({
          ...seasonFields,
          fees: rows(visaFee),
          expressSupplement: optional(visaFee),
        }),
      ),
    }),
  ),
});

const pricingChecks = {
  stay: stayPricing,
  transport: transportPricing,
  activity: activityPricing,
  visa: visaPricing,
};
const cardBase = shape({
  ...identity,
  code: nonempty,
  vendorId: id,
  supplierId: id,
  currency: (value) => string(value) && /^[A-Z]{3}$/.test(value),
  yearLabel: nonempty,
  tax,
  markupPercent: number,
  notes: string,
  draft: optional(bool),
  source: shape({
    reference: string,
    confirmed: bool,
    illustrative: optional(bool),
  }),
  clonedFrom: optional(shape({ cardId: id, revision: positive })),
});

export function isCardSnapshot(value: unknown): value is RateCardSnapshot {
  return (
    isRow(value) &&
    string(value.kind) &&
    Object.hasOwn(pricingChecks, value.kind) &&
    cardBase(value) &&
    range({ from: value.validFrom, to: value.validTo }) &&
    pricingChecks[value.kind as keyof typeof pricingChecks](value.pricing)
  );
}

function isCard(value: unknown): value is RateCard {
  return (
    isCardSnapshot(value) &&
    isRow(value) &&
    positive(value.revision) &&
    Array.isArray(value.history) &&
    value.history.length === value.revision &&
    value.history.every(
      (entry, index) =>
        isRow(entry) &&
        entry.revision === index + 1 &&
        string(entry.who) &&
        string(entry.when) &&
        Number.isFinite(Date.parse(entry.when)) &&
        string(entry.summary) &&
        array(string)(entry.changedFields) &&
        (index === 0
          ? entry.previousSnapshot === null
          : isCardSnapshot(entry.previousSnapshot) &&
            entry.previousSnapshot.id === value.id),
    )
  );
}

export function validRelations(data: SupplyData): boolean {
  const vendors = new Set(data.vendors.map((row) => row.id));
  const suppliers = new Map(data.suppliers.map((row) => [row.id, row]));
  const pairs = new Set<string>();
  for (const link of data.links) {
    const key = JSON.stringify([link.vendorId, link.supplierId]);
    if (
      !vendors.has(link.vendorId) ||
      !suppliers.has(link.supplierId) ||
      pairs.has(key)
    )
      return false;
    pairs.add(key);
  }
  return data.rateCards.every(
    (card) =>
      suppliers.get(card.supplierId)?.kind === card.kind &&
      pairs.has(JSON.stringify([card.vendorId, card.supplierId])),
  );
}

export function isSupplyData(value: unknown): value is SupplyData {
  return (
    shape({
      vendors: rows(isVendor),
      suppliers: rows(isSupplier),
      links: rows(isLink),
      rateCards: rows(isCard),
    })(value) && validRelations(value as SupplyData)
  );
}
