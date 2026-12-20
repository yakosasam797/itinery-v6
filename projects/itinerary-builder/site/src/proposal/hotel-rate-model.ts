import type { Service } from "./model";
import {
  costingContext,
  calculateVendorCost,
  newVendorCosting,
  vendorCards,
  type VendorCard,
  type VendorCosting,
} from "./vendor-rates";
import {
  factsFor,
  operations,
  type OperationalProposal,
} from "./operations-model";

export function hotelCardFor(s: Service): VendorCard | undefined {
  return vendorCards.find(
    (card) =>
      card.type === "Stay" &&
      (s.vendorId === `rate-card:${card.id}` ||
        s.vendorName?.toLowerCase() === card.vendor.toLowerCase()),
  );
}

export function initialHotelRate(
  p: OperationalProposal,
  s: Service,
  day: number,
  card: VendorCard,
): VendorCosting {
  const config = newVendorCosting(p, s, day, card);
  if (!p.operations?.facts[s.id]?.endDay) {
    let checkout = Math.min(p.days.length, day + 1);
    while (
      checkout < p.days.length &&
      p.days[checkout - 1].location === p.days[day - 1].location
    )
      checkout++;
    config.endDay = checkout;
  }
  return config;
}

export function changeHotelOptions(
  config: VendorCosting,
  values: Partial<
    Pick<VendorCosting, "roomType" | "mealPlan" | "startDay" | "endDay">
  >,
): VendorCosting {
  return {
    ...config,
    ...values,
    overrides: {},
    noCharge: false,
    detail: config.detail
      ? {
          ...config.detail,
          rateConfirmed: false,
          availabilityConfirmed: false,
          sellingOverride: undefined,
        }
      : undefined,
  };
}

export const hotelRateOfferings: Service[] = vendorCards
  .filter((card) => card.type === "Stay")
  .map((card) => ({
    id: `hotel-card-${card.id}`,
    type: "Stay",
    title: `${card.vendor} accommodation`,
    description: card.title,
    vendorId: `rate-card:${card.id}`,
    vendorName: card.vendor,
    inventoryItemId: `${card.code}:v${card.version}`,
    time: "14:00",
    price: 0,
    cost: 0,
    image: "",
    layout: "image-left",
    internalNote: "",
    optional: false,
  }));

export function hotelRatePatch(
  p: OperationalProposal,
  s: Service,
  config: VendorCosting,
): Partial<OperationalProposal> {
  const draft = { ...config, reviewContext: costingContext(p, s) };
  const result = calculateVendorCost(p, s, draft);
  const card = result.card;
  if (!card || card.type !== "Stay")
    throw new Error("Choose an accommodation rate card.");
  const o = operations(p);
  const rate = result.issues.length
    ? "Unpriced"
    : draft.noCharge
      ? "Included at no charge"
      : "Priced";
  return {
    days: p.days.map((day) => ({
      ...day,
      services: day.services.map((service) =>
        service.id === s.id
          ? {
              ...service,
              price: result.sell,
              cost: result.supplierTotal,
              vendorName: card.vendor,
              vendorId: `rate-card:${card.id}`,
              inventoryItemId: `${card.code}:v${card.version}`,
            }
          : service,
      ),
    })),
    operations: {
      ...o,
      costings: { ...o.costings, [s.id]: draft },
      rates: { ...o.rates, [s.id]: rate },
      facts: {
        ...o.facts,
        [s.id]: {
          ...factsFor(p, s, draft.startDay),
          quantity: p.rooms || 1,
          basis: "Total",
          startDay: draft.startDay,
          endDay: draft.endDay,
          roomType: draft.roomType,
          mealPlan: draft.mealPlan,
          confirmation: result.issues.length ? "To confirm" : "Confirmed",
        },
      },
    },
  };
}
