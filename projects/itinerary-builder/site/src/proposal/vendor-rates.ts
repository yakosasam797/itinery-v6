import type { OperationalProposal } from "./operations-model";
import type { Service } from "./model";
import { dateAt } from "./direction-model";
import {
  calculateDetailedCost,
  detailedCards,
  newDetailedSettings,
  validDetailedSettings,
  type DetailedCosting,
} from "./service-rate-cards";

export type TaxBasis = "Unconfirmed" | "Added" | "Included" | "Not applicable";
export type BedChoice = "With bed" | "Without bed" | "Sharing existing bed";
export interface RateOverride {
  amount: number;
  reason: string;
}
export interface VendorCosting {
  detail?: DetailedCosting;
  schema: 1;
  cardId: string;
  cardVersion: number;
  startDay: number;
  endDay: number;
  roomType: string;
  mealPlan: string;
  beds: Record<string, BedChoice>;
  option: string;
  participants: number;
  adults: number;
  units: number;
  sessions: number;
  mode: "Local" | "One way";
  vehicle: string;
  package: string;
  route: string;
  hours: number;
  km: number;
  pickupTime: string;
  extras: Record<string, number>;
  overrides: Record<string, RateOverride>;
  adjustments: {
    id: string;
    label: string;
    amount: number;
    quantity: number;
  }[];
  taxBasis: TaxBasis;
  taxPercent: number | null;
  markup: number;
  noCharge: boolean;
  reviewContext: string;
}
export interface VendorCard {
  id: string;
  code: string;
  title: string;
  vendor: string;
  type: "Stay" | "Experience" | "Transfer" | "Visa";
  detailed?: boolean;
  version: number;
  from: string;
  to: string;
  markup: number;
  taxBasis: TaxBasis;
  taxPercent: number | null;
  currency: "INR";
  weekdays: number[];
}
// Transcribed from the supplied screenshots. Missing cells remain null.
// These are example source records, not a connection to a live vendor CRM.
export const vendorCards: VendorCard[] = [
  {
    id: "hill-retreat",
    code: "RC-2026-0119",
    title: "Hill Retreat price · 2026–27",
    vendor: "Hill Retreat",
    type: "Stay",
    version: 1,
    from: "2026-04-01",
    to: "2027-03-31",
    markup: 15,
    taxBasis: "Unconfirmed",
    taxPercent: null,
    currency: "INR",
    weekdays: [1, 1, 1, 1, 1, 1, 1],
  },
  {
    id: "backwater-kayak",
    code: "RC-ACT-KAYAK-TRAIL",
    title: "Backwater kayak rates",
    vendor: "Backwater Kayak",
    type: "Experience",
    version: 1,
    from: "2026-10-01",
    to: "2027-03-31",
    markup: 0,
    taxBasis: "Added",
    taxPercent: null,
    currency: "INR",
    weekdays: [1, 1, 1, 1, 1, 1, 1],
  },
  {
    id: "kochi-transfers",
    code: "RC-KOCHI-LOCAL",
    title: "Kochi airport and local transfers",
    vendor: "Kochi Transfers",
    type: "Transfer",
    version: 1,
    from: "2026-10-01",
    to: "2027-03-31",
    markup: 15,
    taxBasis: "Unconfirmed",
    taxPercent: null,
    currency: "INR",
    weekdays: [1, 1, 1, 1, 1, 1, 1],
  },
  {
    id: "hill-walk",
    code: "RC-2026-0119",
    title: "Hill Retreat · Village walk",
    vendor: "Hill Retreat",
    type: "Experience",
    version: 1,
    from: "2026-04-01",
    to: "2027-03-31",
    markup: 15,
    taxBasis: "Unconfirmed",
    taxPercent: null,
    currency: "INR",
    weekdays: [1, 1, 1, 1, 1, 1, 1],
  },
  ...detailedCards,
];
export const hotelRooms = ["Deluxe", "Premium", "Family Suite"];
export const mealPlans = ["CP", "MAP", "AP"];
export const hotelRates = {
  "Off season": [
    [4500, 5400, 6200],
    [5800, 6700, 7500],
    [9500, 10800, 12000],
  ],
  Season: [
    [5800, 6700, 7500],
    [7200, 8100, 8900],
    [11800, 13100, 14300],
  ],
};
export const activityOptions = [
  {
    id: "guided",
    label: "Guided kayak · Everyone",
    basis: "person",
    rate: 1800,
    capacity: 0,
  },
  {
    id: "kayak",
    label: "Kayak rental · Kayak",
    basis: "unit",
    rate: 2500,
    capacity: 1,
  },
  {
    id: "tandem",
    label: "Kayak rental · Tandem kayak",
    basis: "unit",
    rate: 3600,
    capacity: 2,
  },
];
export const vehicles = [
  { name: "Sedan", seats: 4 },
  { name: "MUV", seats: 6 },
  { name: "Van", seats: 17 },
  { name: "Coach", seats: 35 },
];
export const localPackages = [
  {
    label: "4 hours / 40 km",
    hours: 4,
    km: 40,
    rates: [1800, 2500, 4000, 7000],
  },
  {
    label: "8 hours / 80 km",
    hours: 8,
    km: 80,
    rates: [3000, 4200, 6500, 11000],
  },
  {
    label: "12 hours / 120 km",
    hours: 12,
    km: 120,
    rates: [4200, 6000, 8500, 15000],
  },
];
export const transferRoutes = [
  { label: "Kochi Airport → City Zone A", rates: [1800, 2600, 4500, 8000] },
  { label: "City Zone A → Kochi Airport", rates: [1700, 2500, 4300, 7800] },
];
export const hotelExtras = [
  {
    id: "permit",
    label: "Permit assistance",
    basis: "Per booking",
    rate: null as number | null,
  },
  { id: "bonfire", label: "Bonfire", basis: "Per booking", rate: 1500 },
  {
    id: "pickup",
    label: "Airport pickup · SUV",
    basis: "Per vehicle",
    rate: 3500,
  },
  { id: "drop", label: "Airport drop · SUV", basis: "Per vehicle", rate: 3500 },
  { id: "walk", label: "Village walk", basis: "Per person", rate: 1200 },
];
export function costingContext(p: OperationalProposal, s: Service) {
  return JSON.stringify([
    p.start,
    p.travelers,
    p.children || 0,
    p.infants || 0,
    p.rooms || 1,
    p.operations?.rooms || [],
    p.days.map((d) => [d.id, d.location]),
    p.days.find((d) => d.services.some((v) => v.id === s.id))?.id,
    s.time,
  ]);
}
export function newVendorCosting(
  p: OperationalProposal,
  s: Service,
  day: number,
  card: VendorCard,
): VendorCosting {
  const facts = p.operations?.facts[s.id];
  return {
    schema: 1,
    cardId: card.id,
    cardVersion: card.version,
    startDay: facts?.startDay || day,
    endDay:
      card.type === "Stay"
        ? Math.min(p.days.length, Math.max(day + 1, facts?.endDay || day + 1))
        : facts?.startDay || day,
    ...(card.detailed ? { detail: newDetailedSettings(p, card) } : {}),
    roomType: card.detailed ? "Garden View" : "Deluxe",
    mealPlan: card.detailed ? "EP" : "CP",
    beds: {},
    option:
      card.type === "Visa" ? "30" : card.id === "hill-walk" ? "walk" : "guided",
    participants: p.travelers,
    adults: p.travelers - (p.children || 0) - (p.infants || 0),
    units: 1,
    sessions: 1,
    mode: "One way",
    vehicle: "Sedan",
    package: localPackages[0].label,
    route: card.id === "rc-air-2026" ? "COK → City" : transferRoutes[0].label,
    hours: 4,
    km: 40,
    pickupTime: s.time || "",
    extras: {},
    overrides: {},
    adjustments: [],
    taxBasis: card.taxBasis,
    taxPercent: card.taxPercent,
    markup: card.markup,
    noCharge: false,
    reviewContext: costingContext(p, s),
  };
}
export interface CostRow {
  key: string;
  label: string;
  date?: string;
  rate: number;
  quantity: number;
  unit: string;
  amount: number;
  overridden: boolean;
}
export interface CostResult {
  sellingOverridden?: boolean;
  blocking?: string[];
  trace?: string[];
  taxIncludedWithoutBreakdown?: boolean;
  taxConfirmed: boolean;
  rows: CostRow[];
  issues: string[];
  missing: { key: string; label: string }[];
  subtotal: number;
  supplierTax: number;
  supplierNet: number;
  supplierTotal: number;
  sell: number;
  card?: VendorCard;
}
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const whole = (n: number, min = 0, max = 10000) =>
  Number.isInteger(n) && n >= min && n <= max;
export function calculateVendorCost(
  p: OperationalProposal,
  s: Service,
  c: VendorCosting,
  cards = vendorCards,
): CostResult {
  const detailed = cards.find((v) => v.id === c.cardId && v.detailed);
  if (detailed)
    return calculateDetailedCost(p, s, c, detailed, costingContext(p, s));
  const result: CostResult = {
    taxConfirmed: false,
    rows: [],
    issues: [],
    missing: [],
    subtotal: 0,
    supplierTax: 0,
    supplierNet: 0,
    supplierTotal: 0,
    sell: 0,
  };
  const issue = (message: string) => {
    if (!result.issues.includes(message)) result.issues.push(message);
  };
  const card = cards.find((v) => v.id === c.cardId);
  result.card = card;
  if (!card) {
    issue("The selected vendor rate card is unavailable.");
    return result;
  }
  if (card.type !== s.type)
    issue("The vendor rate card does not match this service type.");
  if (card.version !== c.cardVersion)
    issue(
      "The saved rate-card version is unavailable. Select and review a current version.",
    );
  if (c.reviewContext !== costingContext(p, s))
    issue(
      "Trip dates, travelers, rooms or service timing changed. Review and save this costing again.",
    );
  if (
    !whole(c.startDay, 1, p.days.length) ||
    !whole(c.endDay, c.startDay, p.days.length)
  ) {
    issue("Service dates must fit the itinerary.");
    return result;
  }
  const date = dateAt(p.start, c.startDay - 1);
  const checkDate = (d: string) => {
    if (d < card.from || d > card.to) issue(`Rate card is not valid for ${d}.`);
  };
  const add = (
    key: string,
    label: string,
    rate: number | null,
    quantity: number,
    unit: string,
    date?: string,
    factor = 1,
  ) => {
    if (quantity === 0) return;
    if (!Number.isFinite(quantity) || quantity < 0) {
      issue(`Review the quantity for ${label}.`);
      return;
    }
    const override = c.overrides[key];
    if (
      override &&
      (!Number.isFinite(override.amount) ||
        override.amount < 0 ||
        !override.reason.trim())
    ) {
      issue(`Enter a non-negative override and a reason for ${label}.`);
      if (!result.missing.some((v) => v.key === key))
        result.missing.push({ key, label });
      return;
    }
    const selected = override?.amount ?? rate;
    if (selected === null) {
      if (!result.missing.some((v) => v.key === key))
        result.missing.push({ key, label });
      issue(
        `${label}: rate not supplied. Confirm an override or choose another option.`,
      );
      return;
    }
    result.rows.push({
      key,
      label,
      rate: selected * factor,
      quantity,
      unit,
      date,
      amount: round(selected * quantity * factor),
      overridden: !!override,
    });
  };
  if (card.type === "Stay") {
    const roomIndex = hotelRooms.indexOf(c.roomType),
      mealIndex = mealPlans.indexOf(c.mealPlan);
    const rooms = p.operations?.rooms || [];
    if (roomIndex < 0 || mealIndex < 0)
      issue("Select a supplied room type and meal plan.");
    if (!rooms.length || rooms.length !== (p.rooms || 1))
      issue("Allocate every room in Settings before pricing accommodation.");
    if (
      rooms.reduce(
        (n, r) => n + r.adults + r.childAges.length + r.infants,
        0,
      ) !== p.travelers
    )
      issue("Room allocation must account for every traveler.");
    if (
      rooms.reduce((n, r) => n + r.adults, 0) !==
        p.travelers - (p.children || 0) - (p.infants || 0) ||
      rooms.reduce((n, r) => n + r.childAges.length, 0) !== (p.children || 0) ||
      rooms.reduce((n, r) => n + r.infants, 0) !== (p.infants || 0)
    )
      issue(
        "Room allocation must match the saved adult, child and infant counts.",
      );
    if (c.endDay <= c.startDay)
      issue(
        "Checkout must be after check-in; accommodation is charged per night.",
      );
    for (let i = c.startDay; i < c.endDay; i++) {
      const night = dateAt(p.start, i - 1);
      checkDate(night);
      const md = night.slice(5),
        season =
          md >= "06-15" && md <= "09-15"
            ? "Off season"
            : md >= "09-16" && md <= "11-30"
              ? "Season"
              : undefined;
      const rate =
        season && roomIndex >= 0 && mealIndex >= 0
          ? hotelRates[season][roomIndex][mealIndex]
          : null;
      const multiplier =
        card.weekdays[new Date(`${night}T00:00:00Z`).getUTCDay()];
      if (!Number.isFinite(multiplier) || multiplier < 0) {
        issue(`Weekday multiplier not supplied for ${night}.`);
        continue;
      }
      // The screenshot limits weekday multipliers to nightly/daily rates.
      add(
        "room",
        `${c.roomType} · ${c.mealPlan} · ${season || "Season rate not supplied"}${multiplier !== 1 ? ` · ×${multiplier}` : ""}`,
        rate,
        rooms.length,
        "room-night",
        night,
        multiplier,
      );
      for (const room of rooms) {
        let extraAdults = Math.max(
          0,
          room.adults + room.childAges.filter((age) => age >= 12).length - 2,
        );
        if (extraAdults > 1)
          issue(
            `Room ${rooms.indexOf(room) + 1}: only one extra adult is supplied by this card.`,
          );
        add(
          "extra-adult",
          "Extra adult · 12+",
          1800,
          extraAdults,
          "guest-night",
          night,
        );
        const categories: Record<string, number> = {};
        const children = [
          ...room.childAges.map((age, index) => ({
            age,
            key: `${room.id}:${index}`,
            bed:
              c.beds[`${room.id}:${index}`] ||
              (age <= 4 ? "Sharing existing bed" : room.childBeds),
          })),
          ...Array.from({ length: room.infants }, (_, index) => ({
            age: 0,
            key: `${room.id}:infant:${index}`,
            bed: "Sharing existing bed" as BedChoice,
          })),
        ];
        for (const child of children) {
          if (child.age >= 12) continue;
          const young = child.age <= 4;
          const key = young
            ? child.bed === "Sharing existing bed"
              ? "child-free"
              : "child-young-bed"
            : child.bed === "With bed"
              ? "child-bed"
              : "child-without";
          categories[key] = (categories[key] || 0) + 1;
          add(
            key,
            young ? `Child 0–4 · ${child.bed}` : `Child 5–11 · ${child.bed}`,
            key === "child-free" ? 0 : key === "child-bed" ? 1200 : null,
            1,
            "child-night",
            night,
          );
        }
        if (Object.values(categories).some((n) => n > 1))
          issue(
            `Room ${rooms.indexOf(room) + 1}: the card permits one guest per extra-guest category.`,
          );
      }
      if (md >= "11-01" || md <= "02-28")
        add(
          "heating",
          "Heating · mandatory Nov–Feb",
          500,
          rooms.length,
          "room-night",
          night,
        );
    }
    for (const extra of hotelExtras) {
      const quantity = c.extras[extra.id] || 0;
      if (!whole(quantity)) issue(`Use a whole quantity for ${extra.label}.`);
      if (extra.id === "walk" && quantity) {
        if (
          c.adults < 2 ||
          quantity < 2 ||
          quantity > 8 ||
          quantity > p.travelers
        )
          issue(
            "Village walk needs at least 2 adults and at most 8 participants, within the proposal party.",
          );
      }
      add(
        `extra:${extra.id}`,
        extra.label,
        extra.rate,
        quantity,
        extra.basis.toLowerCase(),
      );
    }
  } else if (card.type === "Experience") {
    checkDate(date);
    if (!whole(c.participants, 1, 100) || !whole(c.adults, 0, c.participants))
      issue("Review participating adults and total participants.");
    if (c.participants > p.travelers)
      issue("Participants cannot exceed the proposal party.");
    if (c.adults > p.travelers - (p.children || 0) - (p.infants || 0))
      issue(
        "Participating adults cannot exceed the adults in the proposal party.",
      );
    if (!whole(c.sessions, 1, 100)) issue("Use a whole number of sessions.");
    if (card.id === "hill-walk") {
      if (c.adults < 2 || c.participants > 8)
        issue(
          "Village walk needs at least 2 adults and at most 8 participants.",
        );
      add(
        "activity",
        "Village walk",
        1200,
        c.participants * c.sessions,
        "participant-session",
      );
    } else {
      const option = activityOptions.find((v) => v.id === c.option);
      if (!option) issue("Select an activity option.");
      else if (option.basis === "person")
        add(
          "activity",
          option.label,
          option.rate,
          c.participants * c.sessions,
          "participant-session",
        );
      else {
        if (!whole(c.units, 1, 100))
          issue("Use a whole number of supplier units.");
        if (c.units * option.capacity < c.participants)
          issue(
            `${c.units} units provide ${c.units * option.capacity} places for ${c.participants} participants.`,
          );
        add(
          "activity",
          option.label,
          option.rate,
          c.units * c.sessions,
          "unit-session",
        );
      }
    }
  } else {
    checkDate(date);
    const vehicle = vehicles.findIndex((v) => v.name === c.vehicle);
    if (vehicle < 0) issue("Choose a supplied vehicle type.");
    if (
      !whole(c.units, 1, 100) ||
      !whole(c.sessions, 1, 100) ||
      !whole(c.participants, 1, 100)
    )
      issue("Review vehicles, trips and passenger counts.");
    if (c.participants > p.travelers)
      issue("Passengers cannot exceed the proposal party.");
    if (vehicle >= 0 && c.units * vehicles[vehicle].seats < c.participants)
      issue(
        `Vehicle capacity is ${c.units * vehicles[vehicle].seats} seats for ${c.participants} passengers.`,
      );
    if (c.mode === "Local") {
      const pack = localPackages.find((v) => v.label === c.package);
      if (!pack) issue("Choose a supplied local package.");
      else {
        add(
          "transport",
          `${pack.label} · ${c.vehicle}`,
          vehicle >= 0 ? pack.rates[vehicle] : null,
          c.units * c.sessions,
          "vehicle-package",
        );
        if (
          !Number.isFinite(c.hours) ||
          c.hours < 0 ||
          !Number.isFinite(c.km) ||
          c.km < 0
        )
          issue("Use non-negative hours and distance.");
        if (c.hours > pack.hours)
          add(
            "extra-hour",
            "Extra hours · supplier rate not supplied",
            null,
            (c.hours - pack.hours) * c.units * c.sessions,
            "vehicle-hour",
          );
        if (c.km > pack.km)
          add(
            "extra-km",
            "Extra distance · supplier rate not supplied",
            null,
            (c.km - pack.km) * c.units * c.sessions,
            "vehicle-km",
          );
      }
    } else {
      const route = transferRoutes.find((v) => v.label === c.route);
      if (!route) issue("Choose a supplied directional route.");
      else
        add(
          "transport",
          `${route.label} · ${c.vehicle}`,
          vehicle >= 0 ? route.rates[vehicle] : null,
          c.units * c.sessions,
          "vehicle-trip",
        );
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.pickupTime))
      issue("Set the pickup time to evaluate the 22:00–06:00 night charge.");
    else if (c.pickupTime >= "22:00" || c.pickupTime < "06:00")
      add(
        "night-pickup",
        "Night pickup · 22:00–06:00",
        500,
        c.sessions,
        "pickup",
      );
  }
  for (const a of c.adjustments) {
    if (
      !a.label.trim() ||
      !Number.isFinite(a.amount) ||
      a.amount < 0 ||
      !whole(a.quantity, 1)
    )
      issue(
        "Give each additional charge a name, non-negative amount and whole quantity.",
      );
    else add(`adjustment:${a.id}`, a.label, a.amount, a.quantity, "charge");
  }
  result.subtotal = round(result.rows.reduce((n, r) => n + r.amount, 0));
  const tax = c.taxPercent;
  if (
    c.taxBasis === "Unconfirmed" ||
    ((c.taxBasis === "Added" || c.taxBasis === "Included") &&
      (tax === null || !Number.isFinite(tax) || tax < 0 || tax > 100))
  )
    issue(
      "Confirm supplier tax treatment and percentage; an unspecified tax is not zero.",
    );
  const percent =
    tax !== null && Number.isFinite(tax) && tax >= 0 && tax <= 100 ? tax : 0;
  result.supplierNet =
    c.taxBasis === "Included"
      ? round(result.subtotal / (1 + percent / 100))
      : result.subtotal;
  result.supplierTax =
    c.taxBasis === "Included"
      ? round(result.subtotal - result.supplierNet)
      : c.taxBasis === "Added"
        ? round((result.subtotal * percent) / 100)
        : 0;
  result.taxConfirmed =
    c.taxBasis === "Not applicable" ||
    (c.taxBasis !== "Unconfirmed" &&
      tax !== null &&
      Number.isFinite(tax) &&
      tax >= 0 &&
      tax <= 100);
  result.supplierTotal =
    c.taxBasis === "Added"
      ? round(result.subtotal + result.supplierTax)
      : result.subtotal;
  if (!Number.isFinite(c.markup) || c.markup < 0 || c.markup > 100)
    issue("Use a selling markup between 0 and 100 percent.");
  result.sell = c.noCharge
    ? 0
    : Math.round(
        result.supplierTotal *
          (1 + (Number.isFinite(c.markup) ? c.markup : 0) / 100),
      );
  return result;
}
export function validVendorCosting(value: unknown): value is VendorCosting {
  if (!value || typeof value !== "object") return false;
  const c = value as VendorCosting;
  const record = (v: unknown) =>
    !!v && typeof v === "object" && !Array.isArray(v);
  return (
    c.schema === 1 &&
    (c.detail === undefined || validDetailedSettings(c.detail)) &&
    typeof c.cardId === "string" &&
    whole(c.cardVersion, 1) &&
    whole(c.startDay, 1, 60) &&
    whole(c.endDay, c.startDay, 60) &&
    [
      "roomType",
      "mealPlan",
      "option",
      "vehicle",
      "package",
      "route",
      "pickupTime",
      "reviewContext",
    ].every((k) => typeof c[k as keyof VendorCosting] === "string") &&
    [c.participants, c.adults, c.units, c.sessions].every((v) =>
      whole(v, 0, 100),
    ) &&
    [c.hours, c.km].every((v) => Number.isFinite(v) && v >= 0 && v <= 100000) &&
    ["Local", "One way"].includes(c.mode) &&
    ["Unconfirmed", "Added", "Included", "Not applicable"].includes(
      c.taxBasis,
    ) &&
    (c.taxPercent === null ||
      (Number.isFinite(c.taxPercent) &&
        c.taxPercent >= 0 &&
        c.taxPercent <= 100)) &&
    Number.isFinite(c.markup) &&
    c.markup >= 0 &&
    c.markup <= 100 &&
    typeof c.noCharge === "boolean" &&
    record(c.beds) &&
    Object.values(c.beds).every((v) =>
      ["With bed", "Without bed", "Sharing existing bed"].includes(v),
    ) &&
    record(c.extras) &&
    Object.values(c.extras).every((v) => whole(v)) &&
    record(c.overrides) &&
    Object.values(c.overrides).every(
      (v) =>
        !!v &&
        Number.isFinite(v.amount) &&
        v.amount >= 0 &&
        v.amount <= 99999999 &&
        typeof v.reason === "string",
    ) &&
    Array.isArray(c.adjustments) &&
    c.adjustments.every(
      (v) =>
        !!v &&
        typeof v.id === "string" &&
        typeof v.label === "string" &&
        Number.isFinite(v.amount) &&
        v.amount >= 0 &&
        whole(v.quantity, 1),
    )
  );
}
