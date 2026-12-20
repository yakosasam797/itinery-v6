import type { BreakdownPart, PriceBreakdown } from "../customer/price-breakdown";
import type {
  CustomerFamilyView,
  CustomerPaymentPlan,
  CustomerStay,
  CustomerTierView,
  FamilyPriceDetails,
} from "./contracts";

export const baliFamilies: CustomerFamilyView[] = [
  { id: "sharma", name: "Sharma family", people: "2 adults, 1 child (8)" },
  { id: "sunita", name: "Sunita Sharma", people: "1 adult" },
];

const travellers: PriceBreakdown["travellers"] = [
  { id: "rahul", name: "Rahul Sharma", kind: "adult", age: 38 },
  { id: "priya", name: "Priya Sharma", kind: "adult", age: 36 },
  { id: "aarav", name: "Aarav Sharma", kind: "child", age: 8, bed: "extra-bed" },
  { id: "sunita", name: "Sunita Sharma", kind: "adult", age: 62 },
];

const parts = (stays: number, transfers: number, activities: number, flights: number, visa: number) =>
  ({ stays, transfers, activities, flights, visa });

type Share = [parts: Partial<Record<BreakdownPart, number>>, beforeTax: number, tax: number, total: number];

function breakdown(
  tripBeforeTax: number, taxTotal: number, total: number,
  personShares: Share[], familyShares: Share[], tcs: [number, number],
): PriceBreakdown & FamilyPriceDetails {
  const values = ([parts, beforeTax, tax, total]: Share) => ({ parts, beforeTax, tax, total });
  const tcsTotal = tcs[0] + tcs[1];
  return {
    status: "ready", pending: [], travellers, tripBeforeTax, taxTotal, total,
    shares: personShares.map((share, index) => ({ travellerId: travellers[index].id, ...values(share) })),
    families: baliFamilies,
    familyShares: familyShares.map((share, index) => ({
      familyId: baliFamilies[index].id,
      travellerIds: index === 0 ? ["rahul", "priya", "aarav"] : ["sunita"],
      ...values(share),
    })),
    tcsByFamily: { sharma: tcs[0], sunita: tcs[1] },
    tcs: { ratePercent: 2, base: total, amount: tcsTotal, payable: total + tcsTotal },
    taxes: [{ id: "package-gst", label: "GST on your trip package (5%)", ratePercent: 5, base: tripBeforeTax, amount: taxTotal }],
    parts: [
      { part: "stays", label: "Stays", total: personShares.reduce((value, [part]) => value + (part.stays ?? 0), 0), items: [] },
      { part: "transfers", label: "Transfers", total: 44800, items: [] },
      { part: "activities", label: "Activities", total: 24108, items: [] },
      { part: "flights", label: "Flights", total: 116235, items: [] },
      { part: "visa", label: "Visa", total: 17485, items: [] },
    ],
    optional: [], roundingNote: true,
  };
}

export const baliComfortBreakdown = breakdown(292004, 14600, 306604, [
  [parts(21672, 11200, 6563, 30051, 4372), 73858, 3693, 77551],
  [parts(21672, 11200, 6563, 30051, 4371), 73857, 3693, 77550],
  [parts(9744, 11200, 4419, 26082, 4371), 55816, 2791, 58607],
  [parts(36288, 11200, 6563, 30051, 4371), 88473, 4423, 92896],
], [
  [parts(53088, 33600, 17545, 86184, 13114), 203531, 10177, 213708],
  [parts(36288, 11200, 6563, 30051, 4371), 88473, 4423, 92896],
], [4274, 1858]);

export const baliPremiumBreakdown = breakdown(326612, 16331, 342943, [
  [parts(30744, 11200, 6563, 30051, 4372), 82930, 4147, 87077],
  [parts(30744, 11200, 6563, 30051, 4371), 82929, 4146, 87075],
  [parts(13104, 11200, 4419, 26082, 4371), 59176, 2959, 62135],
  [parts(49392, 11200, 6563, 30051, 4371), 101577, 5079, 106656],
], [
  [parts(74592, 33600, 17545, 86184, 13114), 225035, 11252, 236287],
  [parts(49392, 11200, 6563, 30051, 4371), 101577, 5079, 106656],
], [4726, 2133]);

const stepLabels = ["To confirm", "Second payment", "Balance"];
const dueLabels = ["When you accept", "Fri 18 Dec 2026", "Sun 10 Jan 2027"];
const dueDates = [undefined, "2026-12-18", "2027-01-10"];
const percentages = ["25%", "50%", "25%"];

function payments(shares: NonNullable<FamilyPriceDetails["familyShares"]>, amounts: [number, number][][]): CustomerPaymentPlan {
  return {
    billing: "per-family",
    payers: shares.map(({ familyId, total }, index) => {
      const steps = amounts[index].map(([amount, tcs], step) => ({
        label: stepLabels[step], dueText: dueLabels[step], dueDate: dueDates[step],
        amount, tcs, pays: amount + tcs, percentLabel: percentages[step],
      }));
      const tcs = steps.reduce((value, step) => value + step.tcs, 0);
      return { familyId, name: baliFamilies[index].name, total, tcs, pays: total + tcs, steps };
    }),
  };
}

export const baliComfortPayments = payments(baliComfortBreakdown.familyShares!, [
  [[53427, 1069], [106854, 2137], [53427, 1068]],
  [[23224, 465], [46448, 929], [23224, 464]],
]);

export const baliPremiumPayments = payments(baliPremiumBreakdown.familyShares!, [
  [[59072, 1182], [118144, 2363], [59071, 1181]],
  [[26664, 533], [53328, 1067], [26664, 533]],
]);

function stay(id: string, title: string, location: string, roomType: string, startDay: number): CustomerStay {
  const dates = ["2027-01-17", "2027-01-20", "2027-01-23"];
  const index = startDay === 1 ? 0 : 1;
  return {
    id, anchor: "stay-" + id, title, location, roomType, image: "",
    startDay, endDay: startDay + 3, nights: 3, checkIn: dates[index], checkOut: dates[index + 1],
    mealPlan: "Breakfast included", rooms: 2,
    familyRooms: [
      { familyId: "sharma", name: "Sharma family", rooms: 1, extraBeds: ["Aarav"] },
      { familyId: "sunita", name: "Sunita Sharma", rooms: 1, extraBeds: [] },
    ],
  };
}

function tier(
  id: string, name: string, note: string, priceBreakdown: CustomerTierView["priceBreakdown"],
  payments: CustomerPaymentPlan, stays: CustomerStay[], differsFrom: string[],
): CustomerTierView {
  return {
    id, name, note, recommended: id === "comfort", priceBreakdown, payments, stays, differsFrom,
    quote: { itinerary: priceBreakdown.tripBeforeTax, tax: priceBreakdown.taxTotal, total: priceBreakdown.total },
    dayStays: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => {
      const stay = stays.find(({ startDay, endDay }) => day >= startDay && day < endDay);
      return [day, stay ? { title: stay.title, anchor: stay.anchor } : null];
    })),
    transport: [],
  };
}

export const baliCustomerTiers: CustomerTierView[] = [
  tier("comfort", "Comfort", "A relaxed family stay", baliComfortBreakdown, baliComfortPayments, [
    stay("semy-deluxe", "Seminyak Family Resort", "Seminyak", "Deluxe", 1),
    stay("ubud-garden", "Ubud Nature Retreat", "Ubud", "Deluxe Garden", 4),
  ], []),
  tier("premium", "Premium", "Pool-view rooms by the sea and a valley-view retreat in Ubud", baliPremiumBreakdown, baliPremiumPayments, [
    stay("semy-pool", "Seminyak Family Resort", "Seminyak", "Premium Pool View", 1),
    stay("ubud-valley", "Ubud Valley View Retreat", "Ubud", "Deluxe Valley View", 4),
  ], ["Seminyak: Premium Pool View", "Ubud: Ubud Valley View Retreat"]),
];
