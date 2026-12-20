import type {
  ActivityExtra,
  Amount,
  DateRange,
  DatedAvailability,
  GuestBed,
  GuestRule,
  RateCard,
  StaySupplement,
  TransportCharge,
  VisaFee,
} from "../supply";
import { newId, titleCase, type EditorCard } from "./model";

type Applies =
  | "Always"
  | "Mandatory"
  | "Optional"
  | "On request"
  | "Included"
  | "At actuals"
  | "Not applicable"
  | "Unconfirmed"
  | "Closed";
type ExtraType =
  | "guest"
  | "supplement"
  | "minimum-nights"
  | "availability"
  | "charge"
  | "addon"
  | "minimum-charge"
  | "express";
export interface ExtraRow {
  id: string;
  type: ExtraType;
  scope?: string;
  parent?: string;
  range?: DateRange;
  applyTo: string[];
  name: string;
  applies: Applies;
  amount?: Amount;
  unit: string;
  hint?: string;
}
export interface ExtraSection {
  title: string;
  label: string;
  type: ExtraType;
  rows: ExtraRow[];
  canAdd: boolean;
}
const chargeMode: Record<TransportCharge["treatment"], Applies> = {
  actual: "At actuals",
  included: "Included",
  "not-applicable": "Not applicable",
  fixed: "Always",
  unconfirmed: "Unconfirmed",
};
const beds: Record<GuestBed, string> = {
  "extra-bed": "extra bed",
  "no-bed": "without bed",
  "existing-bed": "sharing bed",
  cot: "cot",
};
const base = { applyTo: [] };

export function extraSections(card: RateCard): ExtraSection[] {
  const { pricing } = card;
  const availability: ExtraSection = {
    title: "Availability",
    label: "availability rule",
    type: "availability",
    canAdd: true,
    rows: (pricing.availability ?? []).map((row) => ({
      ...base,
      id: row.id,
      type: "availability",
      name: row.reason || titleCase(row.treatment),
      applies: row.treatment === "closed" ? "Closed" : "On request",
      unit: "",
      range: { from: row.from, to: row.to },
    })),
  };
  switch (pricing.kind) {
    case "stay":
      return [
        {
          title: "Extra guests",
          label: "extra guest price",
          type: "guest",
          canAdd: false,
          rows: pricing.guestRules.map((row) => ({
            ...base,
            id: row.id,
            type: "guest",
            scope: [row.mealPlanId, pricing.seasons.find(({ id }) => id === row.seasonId)?.name]
              .filter(Boolean).join(" · ") || undefined,
            name:
              (row.category === "adult"
                ? "Extra adult"
                : row.category === "child" && (row.maxAge ?? 99) <= 5
                  ? "Young child"
                  : titleCase(row.category)) +
              (row.minAge !== undefined
                ? " (" + row.minAge + (row.maxAge === undefined ? "+" : "–" + row.maxAge) + ")"
                : "") +
              " · " +
              beds[row.bed],
            applies: "Always",
            unit: "night",
            amount: row.amount,
            applyTo: row.roomTypeId ? [row.roomTypeId] : [],
            hint: [
              pricing.roomTypes.find(({ id }) => id === row.roomTypeId)?.name,
              row.mealPlanId,
              pricing.seasons.find(({ id }) => id === row.seasonId)?.name,
            ]
              .filter(Boolean)
              .join(" · "),
          })),
        },
        {
          title: "Supplements",
          label: "supplement",
          type: "supplement",
          canAdd: true,
          rows: pricing.supplements.map((row) => ({
            ...base,
            id: row.id,
            type: "supplement",
            name: row.name,
            applies: row.onRequest ? "On request" : row.required ? "Mandatory" : "Optional",
            unit: row.unit,
            amount: row.amount,
            range: row.ranges?.[0],
            hint: row.ranges?.length === 0 ? "Confirm applicable dates" : undefined,
          })),
        },
        {
          title: "Stay rules",
          label: "minimum stay",
          type: "minimum-nights",
          canAdd: true,
          rows: [
            ...pricing.minimumNights.map((row, index): ExtraRow => ({
              ...base,
              id: String(index),
              name: "Minimum " + row.nights + (row.nights === 1 ? " night" : " nights"),
              type: "minimum-nights",
              applies: "Mandatory",
              unit: "stay",
              amount: row.nights,
              range: row,
            })),
            ...availability.rows,
          ],
        },
      ];
    case "transport":
      return [
        {
          title: "Charges",
          label: "charge",
          type: "charge",
          canAdd: true,
          rows: pricing.charges.map((row) => ({
            ...base,
            id: row.id,
            type: "charge",
            name: row.name,
            applies: chargeMode[row.treatment],
            unit: row.unit,
            amount: row.amount,
            applyTo: row.vehicleIds ?? [],
            hint: [
              row.trigger?.kind === "night-pickup"
                ? row.trigger.from + "–" + row.trigger.to
                : row.trigger?.kind === "waiting-over"
                  ? "After " + row.trigger.minutes + " min"
                  : row.trigger?.kind === "distance-over"
                    ? "Beyond " + row.trigger.km + " km"
                    : undefined,
              row.treatment === "actual"
                ? row.paidBy === "customer"
                  ? "Customer pays"
                  : "Added to cost"
                : undefined,
              ...(row.vehicleIds ?? []).map(
                (id) => pricing.vehicles.find((vehicle) => vehicle.id === id)?.name,
              ),
            ]
              .filter(Boolean)
              .join(" · "),
          })),
        },
        availability,
      ];
    case "activity":
      return [
        {
          title: "Add-ons",
          label: "add-on",
          type: "addon",
          canAdd: Boolean(pricing.options.length),
          rows: pricing.options.flatMap((option) =>
            (option.extras ?? []).map((row) => ({
              ...base,
              id: row.id,
              type: "addon",
              name: row.name,
              scope: option.id,
              hint: option.name,
              applies: row.onRequest ? "On request" : row.required ? "Mandatory" : "Optional",
              unit: row.unit,
              amount: row.amount,
            })),
          ),
        },
        {
          title: "Minimum charge",
          label: "minimum charge",
          type: "minimum-charge",
          canAdd: pricing.options.some((option) => option.minCharge === undefined),
          rows: pricing.options.flatMap((option) =>
            option.minCharge === undefined
              ? []
              : [
                  {
                    ...base,
                    id: option.id,
                    type: "minimum-charge",
                    scope: option.id,
                    name: option.name,
                    unit: "booking",
                    applies: "Mandatory",
                    amount: option.minCharge,
                  },
                ],
          ),
        },
        availability,
      ];
    case "visa":
      return [
        {
          title: "Optional services",
          label: "express supplement",
          type: "express",
          canAdd: pricing.products.some((product) =>
            product.periods.some((period) => !period.expressSupplement),
          ),
          rows: pricing.products.flatMap((product) =>
            product.periods.flatMap((period) => {
              const fee = period.expressSupplement;
              return fee
                ? [
                    {
                      ...base,
                      id: period.id,
                      type: "express",
                      scope: product.id,
                      parent: period.id,
                      name: fee.name,
                      hint: product.name + " · " + period.name,
                      applies: fee.onRequest ? "On request" : "Optional",
                      unit: fee.unit,
                      amount:
                        typeof fee.amount === "object" && fee.amount !== null
                          ? (fee.amount.all ?? null)
                          : fee.amount,
                      range: period.ranges[0],
                    },
                  ]
                : [];
            }),
          ),
        },
        availability,
      ];
  }
}

export function newExtra(type: ExtraType): ExtraRow {
  const defaults: Record<ExtraType, { unit: string; applies: Applies }> = {
    guest: { unit: "night", applies: "Always" },
    supplement: { unit: "adult", applies: "Optional" },
    "minimum-nights": { unit: "stay", applies: "Mandatory" },
    availability: { unit: "", applies: "Closed" },
    charge: { unit: "hire", applies: "Always" },
    addon: { unit: "person", applies: "Optional" },
    "minimum-charge": { unit: "booking", applies: "Mandatory" },
    express: { unit: "applicant", applies: "On request" },
  };
  return {
    ...base,
    ...defaults[type],
    type,
    id: newId(),
    name: type === "express" ? "Express processing" : "",
    amount: type === "minimum-nights" ? 3 : null,
  };
}

const upsert = <T extends { id: string }>(rows: T[], id: string, item: T) =>
  rows.some((row) => row.id === id) ? rows.map((row) => (row.id === id ? item : row)) : [...rows, item];

export function applyExtra(
  card: EditorCard,
  row: ExtraRow,
  before?: ExtraRow,
  paidBy?: TransportCharge["paidBy"],
) {
  const { pricing } = card;
  const { type, range, name, applies, id } = row;
  const amount = row.amount ?? null;
  if (type === "availability" && range) {
    const detail: DatedAvailability = {
      ...range,
      id,
      reason: name,
      treatment: applies === "Closed" ? "closed" : "on-request",
    };
    pricing.availability = upsert(pricing.availability ?? [], id, detail);
  }
  if (pricing.kind === "stay") {
    if (type === "guest") {
      const rule: GuestRule | undefined = pricing.guestRules.find((item) => item.id === id);
      if (rule) {
        rule.amount = amount;
        rule.roomTypeId = row.applyTo[0];
      }
    }
    if (type === "supplement") {
      const old = pricing.supplements.find((item) => item.id === id);
      const datesChanged = range?.from !== before?.range?.from || range?.to !== before?.range?.to;
      const detail: StaySupplement = {
        ...old,
        id,
        name,
        amount,
        required: applies === "Mandatory",
        onRequest: applies === "On request",
        unit: row.unit as StaySupplement["unit"],
        ranges: datesChanged ? (range ? [range] : undefined) : old?.ranges,
      };
      pricing.supplements = upsert(pricing.supplements, id, detail);
    }
    if (type === "minimum-nights" && range) {
      const rule = { ...range, nights: amount ?? 1 };
      if (before) pricing.minimumNights[Number(id)] = rule;
      else pricing.minimumNights.push(rule);
    }
  }
  if (pricing.kind === "transport" && type === "charge") {
    const old = pricing.charges.find((item) => item.id === id);
    const treatment =
      (Object.entries(chargeMode) as [TransportCharge["treatment"], Applies][]).find(
        ([, label]) => label === applies,
      )?.[0] ?? "fixed";
    const detail: TransportCharge = {
      ...old,
      id,
      name,
      treatment,
      amount: treatment === "fixed" ? amount : null,
      unit: row.unit as TransportCharge["unit"],
      paidBy: paidBy ?? old?.paidBy ?? "agency",
      vehicleIds: row.applyTo.length ? row.applyTo : undefined,
    };
    pricing.charges = upsert(pricing.charges, id, detail);
  }
  if (pricing.kind === "activity") {
    if (type === "addon") {
      if (before && before.scope !== row.scope) removeExtra(card, before);
      const option = pricing.options.find((item) => item.id === row.scope);
      if (option) {
        const old = option.extras?.find((item) => item.id === id);
        const detail: ActivityExtra = {
          ...old,
          id,
          name,
          amount,
          required: applies === "Mandatory",
          onRequest: applies === "On request",
          unit: row.unit as ActivityExtra["unit"],
        };
        option.extras = upsert(option.extras ?? [], id, detail);
      }
    }
    if (type === "minimum-charge") {
      if (before && before.scope !== row.scope) removeExtra(card, before);
      const option = pricing.options.find((item) => item.id === row.scope);
      if (option) option.minCharge = amount;
    }
  }
  if (pricing.kind === "visa" && type === "express") {
    if (before && before.parent !== row.parent) removeExtra(card, before);
    const period = pricing.products
      .find((product) => product.id === row.scope)
      ?.periods.find((period) => period.id === row.parent);
    if (period) {
      const old = period.expressSupplement;
      const detail: VisaFee = {
        ...old,
        id: old?.id ?? "express",
        name,
        amount,
        role: old?.role ?? "service",
        unit: row.unit as VisaFee["unit"],
        onRequest: applies === "On request",
      };
      period.expressSupplement = detail;
    }
  }
}

export function removeExtra({ pricing }: EditorCard, row: ExtraRow) {
  if (row.type === "availability")
    pricing.availability = pricing.availability?.filter((item) => item.id !== row.id);
  if (pricing.kind === "stay") {
    if (row.type === "guest") pricing.guestRules = pricing.guestRules.filter((item) => item.id !== row.id);
    if (row.type === "supplement")
      pricing.supplements = pricing.supplements.filter((item) => item.id !== row.id);
    if (row.type === "minimum-nights") pricing.minimumNights.splice(Number(row.id), 1);
  }
  if (pricing.kind === "transport" && row.type === "charge")
    pricing.charges = pricing.charges.filter((item) => item.id !== row.id);
  if (pricing.kind === "activity") {
    const option = pricing.options.find((item) => item.id === row.scope);
    if (option && row.type === "addon") option.extras = option.extras?.filter((item) => item.id !== row.id);
    if (option && row.type === "minimum-charge") delete option.minCharge;
  }
  if (pricing.kind === "visa" && row.type === "express") {
    const period = pricing.products
      .find((item) => item.id === row.scope)
      ?.periods.find((item) => item.id === row.parent);
    if (period) delete period.expressSupplement;
  }
}
