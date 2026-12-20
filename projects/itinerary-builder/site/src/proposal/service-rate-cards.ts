import { dateAt } from "./direction-model";
import type { OperationalProposal } from "./operations-model";
import type { Service } from "./model";
import type { CostResult, VendorCard, VendorCosting } from "./vendor-rates";

export type TransportMethod =
  "Local" | "One way" | "Outstation" | "Daily hire" | "Whole trip";
export type ChargeTreatment =
  "Unconfirmed" | "Included" | "Not applicable" | "Fixed" | "At actuals";
export interface DetailedCosting {
  sellingOverride?: { amount: number; reason: string };
  method: TransportMethod;
  pickup: string;
  dropoff: string;
  bags: number;
  staffSeats: number;
  seatsPerVehicle: number | null;
  bagsPerVehicle: number | null;
  waitingMinutes: number;
  stops: number;
  minimumKmPerDay: number | null;
  dailyUsage: Record<string, { km: number; hours: number }>;
  charges: Record<
    string,
    { treatment: ChargeTreatment; amount: number | null; reason: string }
  >;
  rateConfirmed: boolean;
  availabilityConfirmed: boolean;
  confirmationReference: string;
  taxEvidence: string;
  weekendRule: "Unconfirmed" | "Fri/Sat" | "Sat/Sun";
  weekendEvidence: string;
  requestedSession: string;
  transferCostedElsewhere: boolean;
  participantGroups: {
    id: string;
    category: string;
    age: number | null;
    count: number;
  }[];
  nationality: string;
  applicationDate: string;
  applyFrom: string;
  express: boolean;
  galaAdults: number;
  galaChildrenConfirmed: boolean;
  extraAdults: Record<string, number>;
  allowAdditionalMarkup: boolean;
}
export type CostingStatus =
  | "Calculated"
  | "Needs rate"
  | "Needs confirmation"
  | "Cannot sell"
  | "Manual override"
  | "Needs review";
const wholeINR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const preciseINR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const supplierMoney = (amount: number) =>
  (Number.isInteger(amount) ? wholeINR : preciseINR).format(amount);
export const referenceOrigin =
  "https://pr-27-paryatech-studio.vimaksh.workers.dev/lab/t/vendors/v17-C";
const card = (
  id: string,
  code: string,
  title: string,
  vendor: string,
  type: VendorCard["type"],
  from: string,
  to: string,
  taxBasis: VendorCard["taxBasis"],
  markup = 15,
): VendorCard => ({
  id,
  code,
  title,
  vendor,
  type,
  from,
  to,
  taxBasis,
  markup,
  taxPercent: null,
  version: 1,
  currency: "INR",
  weekdays: [1, 1, 1, 1, 1, 1, 1],
  detailed: true,
});
// Captured from the user's live reference pages on 2 Nov 2026. These are
// immutable reference snapshots, not live CRM records or availability holds.
export const detailedCards: VendorCard[] = [
  card(
    "rc-air-2026",
    "RC-2026-0301",
    "Airport transfer rates · 2026",
    "BlueWave Transfers",
    "Transfer",
    "2026-01-01",
    "2026-12-31",
    "Included",
  ),
  card(
    "rc-kerala-private-hire",
    "RC-KERALA-HIRE",
    "Kerala private hire rates",
    "BlueWave Transfers",
    "Transfer",
    "2026-10-01",
    "2027-03-31",
    "Unconfirmed",
  ),
  card(
    "rc-kochi-local-transfers",
    "RC-KOCHI-LOCAL",
    "Kochi airport and local transfers",
    "BlueWave Transfers",
    "Transfer",
    "2026-10-01",
    "2027-03-31",
    "Unconfirmed",
  ),
  card(
    "rc-acc-2627",
    "RC-2026-0114",
    "Accommodation tariff · 2026–27",
    "Example Hospitality",
    "Stay",
    "2026-04-01",
    "2027-03-31",
    "Included",
  ),
  card(
    "rc-act-kayak-trail",
    "RC-ACT-KAYAK-TRAIL",
    "Backwater kayak rates",
    "Trailmakers Experiences",
    "Experience",
    "2026-10-01",
    "2027-03-31",
    "Added",
    0,
  ),
  card(
    "rc-visa-uae",
    "RC-2026-0218",
    "Visa services tariff · UAE · 2026",
    "Atlas Visa Services",
    "Visa",
    "2026-04-01",
    "2026-09-30",
    "Added",
  ),
];
export const accommodationRooms = [
  "Garden View",
  "Lake View",
  "Lake View Suite",
];
export const accommodationMeals = ["EP", "CP", "MAP", "AP"];
export const accommodationSeasons = [
  {
    name: "Low",
    from: "2026-04-15",
    to: "2026-09-30",
    rates: [
      [5200, 6000, 7100, 8400],
      [6800, 7600, 8700, 10000],
      [11500, 12300, 13400, 14700],
    ],
    weekend: [900, 1200, 1800],
  },
  {
    name: "Shoulder",
    from: "2026-10-01",
    to: "2026-12-19",
    rates: [
      [6400, 7200, 8300, 9600],
      [8200, 9000, 10100, 11400],
      [13800, 14600, 15700, 17000],
    ],
    weekend: [1100, 1500, 2200],
  },
  {
    name: "Peak",
    from: "2026-12-20",
    to: "2027-04-14",
    rates: [
      [8600, 9400, 10500, 11800],
      [11000, 11800, 12900, 14200],
      [18400, 19200, 20300, 21600],
    ],
    weekend: [1600, 2100, 3200],
  },
];
export const accommodationExtras = [
  {
    id: "pickup",
    label: "Airport pickup · sedan",
    rate: 2200,
    basis: "vehicle",
    capacity: 3,
  },
  {
    id: "drop",
    label: "Airport drop · sedan",
    rate: 2200,
    basis: "vehicle",
    capacity: 3,
  },
  {
    id: "early",
    label: "Early check-in · before 10:00",
    rate: 0,
    basis: "booking",
  },
  { id: "laundry", label: "Laundry", rate: null, basis: "item" },
  {
    id: "sunrise",
    label: "Sunrise kayak",
    rate: 1800,
    basis: "person",
    minAdults: 1,
    max: 6,
  },
  {
    id: "reef",
    label: "Guided reef walk",
    rate: 2400,
    basis: "person",
    minAdults: 2,
    max: 10,
  },
  {
    id: "cruise",
    label: "Sunset cruise",
    rate: 3200,
    basis: "person",
    minAdults: 2,
    max: 12,
  },
];
export const transportPackages = [
  {
    name: "4 hours / 40 km",
    hours: 4,
    km: 40,
    rates: [1800, 2500, 4000, 7000],
  },
  {
    name: "8 hours / 80 km",
    hours: 8,
    km: 80,
    rates: [3000, 4200, 6500, 11000],
  },
  {
    name: "12 hours / 120 km",
    hours: 12,
    km: 120,
    rates: [4200, 6000, 8500, 15000],
  },
];
export const transportRoutes = [
  { name: "Kochi Airport → City Zone A", rates: [1800, 2600, 4500, 8000] },
  { name: "City Zone A → Kochi Airport", rates: [1700, 2500, 4300, 7800] },
];
export const airportRoutes = [
  { name: "COK → City", rates: [2200, 3200, 4500] },
  { name: "City → COK", rates: [2200, 3200, 4500] },
];
export const standardVehicles = [
  { name: "Sedan", seats: 4 },
  { name: "MUV", seats: 6 },
  { name: "Van", seats: 17 },
  { name: "Coach", seats: 35 },
];
export const airportVehicles = [
  { name: "Sedan", seats: 0 },
  { name: "SUV", seats: 0 },
  { name: "Tempo traveller", seats: 0 },
];
export const visaProducts = [
  {
    id: "30",
    label: "Tourist 30 days · Single entry · online",
    current: [3200, 1800, 2500, 900],
    announced: [3400, 1900, 2600, 900],
  },
  {
    id: "60",
    label: "Tourist 60 days · Single entry · online",
    current: [4800, 1800, 2800, 900],
    announced: [5100, 1900, 2900, 900],
  },
  {
    id: "90",
    label: "Tourist 90 days · Multiple entry · centre",
    current: [7200, 2200, 3200, 1200],
    announced: [7600, 2300, 3400, null],
  },
];
export const visaComponents = [
  "Government fee",
  "Visa-centre fee",
  "Vendor fee",
  "Biometrics",
];
export const activityPricing = [
  {
    id: "guided",
    name: "Guided paddle · Everyone",
    basis: "person",
    rate: 1800,
    capacity: 0,
  },
  {
    id: "kayak",
    name: "Kayak hire / session",
    basis: "unit",
    rate: 2500,
    capacity: 1,
  },
  {
    id: "tandem",
    name: "Tandem kayak / session",
    basis: "unit",
    rate: 3600,
    capacity: 2,
  },
];
export const airportChargeNames: Record<string, string> = {
  driver: "Driver allowance",
  fuel: "Fuel",
  tolls: "Tolls and permits",
  parking: "Airport parking",
  night: "Night or early pickup",
  stops: "Additional stops",
};
export function newDetailedSettings(
  p: OperationalProposal,
  card: VendorCard,
): DetailedCosting {
  return {
    method: card.id === "rc-air-2026" ? "One way" : "Local",
    pickup: "",
    dropoff: "",
    bags: 0,
    staffSeats: 0,
    seatsPerVehicle: null,
    bagsPerVehicle: null,
    waitingMinutes: 0,
    stops: 0,
    minimumKmPerDay: null,
    dailyUsage: {},
    charges: {},
    rateConfirmed: false,
    availabilityConfirmed: false,
    confirmationReference: "",
    taxEvidence:
      card.id === "rc-acc-2627"
        ? "Saved supplier policy: room and meal rates include GST; no supplier tax is added again."
        : "",
    weekendRule: "Unconfirmed",
    weekendEvidence: "",
    requestedSession: "",
    transferCostedElsewhere: false,
    participantGroups: [
      { id: "everyone", category: "Everyone", age: null, count: p.travelers },
    ],
    nationality: "",
    applicationDate: p.start,
    applyFrom: "",
    express: false,
    galaAdults: p.travelers - (p.children || 0) - (p.infants || 0),
    galaChildrenConfirmed: false,
    extraAdults: {},
    allowAdditionalMarkup: false,
  };
}
const finite = (n: unknown, max = 99999999) =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;
const integer = (n: unknown, max = 10000) =>
  finite(n, max) && Number.isInteger(n);
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function validDetailedSettings(v: unknown): v is DetailedCosting {
  if (!object(v)) return false;
  return (
    (v.sellingOverride === undefined ||
      (object(v.sellingOverride) &&
        finite(v.sellingOverride.amount) &&
        typeof v.sellingOverride.reason === "string")) &&
    ["Local", "One way", "Outstation", "Daily hire", "Whole trip"].includes(
      String(v.method),
    ) &&
    [
      "pickup",
      "dropoff",
      "confirmationReference",
      "taxEvidence",
      "weekendEvidence",
      "requestedSession",
      "nationality",
      "applicationDate",
      "applyFrom",
    ].every((k) => typeof v[k] === "string") &&
    [
      "rateConfirmed",
      "availabilityConfirmed",
      "transferCostedElsewhere",
      "express",
      "galaChildrenConfirmed",
      "allowAdditionalMarkup",
    ].every((k) => typeof v[k] === "boolean") &&
    ["bags", "staffSeats", "waitingMinutes", "stops", "galaAdults"].every((k) =>
      integer(v[k]),
    ) &&
    ["seatsPerVehicle", "bagsPerVehicle", "minimumKmPerDay"].every(
      (k) => v[k] === null || finite(v[k], 100000),
    ) &&
    ["Unconfirmed", "Fri/Sat", "Sat/Sun"].includes(String(v.weekendRule)) &&
    object(v.dailyUsage) &&
    Object.values(v.dailyUsage).every(
      (r) => object(r) && finite(r.km, 100000) && finite(r.hours, 24),
    ) &&
    object(v.charges) &&
    Object.values(v.charges).every(
      (r) =>
        object(r) &&
        [
          "Unconfirmed",
          "Included",
          "Not applicable",
          "Fixed",
          "At actuals",
        ].includes(String(r.treatment)) &&
        (r.amount === null || finite(r.amount)) &&
        typeof r.reason === "string",
    ) &&
    object(v.extraAdults) &&
    Object.values(v.extraAdults).every((n) => integer(n, 100)) &&
    Array.isArray(v.participantGroups) &&
    v.participantGroups.every(
      (g) =>
        object(g) &&
        typeof g.id === "string" &&
        typeof g.category === "string" &&
        (g.age === null || integer(g.age, 120)) &&
        integer(g.count, 100),
    )
  );
}
export function costingStatus(result?: CostResult): CostingStatus {
  if (!result) return "Needs review";
  if (result.blocking?.length) return "Cannot sell";
  if (result.missing.length) return "Needs rate";
  if (result.issues.some((v) => v.includes("changed") || v.includes("version")))
    return "Needs review";
  if (result.issues.length) return "Needs confirmation";
  return result.sellingOverridden || result.rows.some((r) => r.overridden)
    ? "Manual override"
    : "Calculated";
}

export function calculateDetailedCost(
  p: OperationalProposal,
  s: Service,
  c: VendorCosting,
  card: VendorCard,
  context: string,
): CostResult {
  const r: CostResult = {
    card,
    taxConfirmed: false,
    rows: [],
    issues: [],
    missing: [],
    subtotal: 0,
    supplierTax: 0,
    supplierNet: 0,
    supplierTotal: 0,
    sell: 0,
    blocking: [],
    trace: [],
  };
  const d = c.detail;
  const issue = (text: string, block = false) => {
    if (!r.issues.includes(text)) r.issues.push(text);
    if (block && !r.blocking!.includes(text)) r.blocking!.push(text);
  };
  if (!validDetailedSettings(d)) {
    issue(
      "This saved costing has invalid requirements. Select the rate card again.",
      true,
    );
    return r;
  }
  if (card.type !== s.type)
    issue("The rate card does not match this service type.", true);
  if (card.version !== c.cardVersion)
    issue(
      "The saved rate-card version is unavailable. Review the source version.",
      true,
    );
  if (c.reviewContext !== context)
    issue(
      "Trip dates, travelers, rooms or service timing changed. Review and save this costing again.",
    );
  if (
    !integer(c.startDay, p.days.length) ||
    c.startDay < 1 ||
    !integer(c.endDay, p.days.length) ||
    c.endDay < c.startDay
  ) {
    issue("Service dates must fit the itinerary.", true);
    return r;
  }
  const date = dateAt(p.start, c.startDay - 1);
  const checkDate = (date: string) => {
    if (date < card.from || date > card.to)
      issue(`Rate card is not valid for ${date}.`, true);
  };
  const missing = (key: string, label: string) => {
    if (!r.missing.some((x) => x.key === key)) r.missing.push({ key, label });
    issue(`${label}: rate not supplied or treatment unconfirmed.`);
  };
  const add = (
    key: string,
    label: string,
    rate: number | null,
    quantity: number,
    unit: string,
    date?: string,
  ) => {
    if (!finite(quantity)) {
      issue(`Review the quantity for ${label}.`, true);
      return;
    }
    if (!quantity) return;
    const override = c.overrides[key];
    if (override && (!finite(override.amount) || !override.reason.trim())) {
      missing(key, label);
      return;
    }
    const selected = override?.amount ?? rate;
    if (selected === null || !finite(selected)) {
      missing(key, label);
      return;
    }
    r.rows.push({
      key,
      label,
      rate: selected,
      quantity,
      unit,
      date,
      amount: Math.round(selected * quantity * 100) / 100,
      overridden: !!override,
    });
    return r.rows[r.rows.length - 1];
  };
  const charge = (
    key: string,
    label: string,
    quantity: number,
    unit: string,
  ) => {
    if (!quantity) return;
    const value = d.charges[key];
    if (!value || value.treatment === "Unconfirmed") {
      missing(`charge:${key}`, label);
      return;
    }
    if (!value.reason.trim()) {
      issue(`Record the supplier confirmation for ${label}.`);
      return;
    }
    if (value.treatment === "At actuals") {
      missing(`charge:${key}`, `${label} · actual amount pending`);
      return;
    }
    const row = add(
      `charge:${key}`,
      `${label} · ${value.treatment}`,
      value.treatment === "Fixed" ? value.amount : 0,
      quantity,
      unit,
    );
    if (value.treatment === "Fixed" && row) row.overridden = true;
  };
  if (card.type === "Stay") {
    const rooms = p.operations?.rooms || [];
    const roomIndex = accommodationRooms.indexOf(c.roomType),
      mealIndex = accommodationMeals.indexOf(c.mealPlan);
    if (roomIndex < 0 || mealIndex < 0)
      issue("Select a supplied room type and meal plan.", true);
    if (c.endDay <= c.startDay)
      issue(
        "Checkout must be after check-in; checkout night is excluded.",
        true,
      );
    if (rooms.length !== (p.rooms || 1) || !rooms.length)
      issue(
        "Allocate every room in Rooms & travelers before pricing this stay.",
        true,
      );
    if (
      rooms.reduce((n, x) => n + x.adults, 0) !==
        p.travelers - (p.children || 0) - (p.infants || 0) ||
      rooms.reduce((n, x) => n + x.childAges.length, 0) !== (p.children || 0) ||
      rooms.reduce((n, x) => n + x.infants, 0) !== (p.infants || 0)
    )
      issue(
        "Room allocation must match every adult, child and infant in the proposal.",
        true,
      );
    const nights = c.endDay - c.startDay;
    r.trace!.push(
      "Each occupied night selects its own season. Checkout night is excluded. Room and meal plan share the room-night basis.",
    );
    for (let day = c.startDay; day < c.endDay; day++) {
      const night = dateAt(p.start, day - 1);
      checkDate(night);
      if (night === "2026-12-25")
        issue(
          "25 Dec 2026 is a hard blackout. This stay cannot be sold.",
          true,
        );
      if (night >= "2026-12-20" && night <= "2027-01-02" && nights < 3)
        issue(
          "Peak holiday dates require a minimum stay of 3 nights. Choose another stay span.",
          true,
        );
      const season = accommodationSeasons.find(
        (x) => night >= x.from && night <= x.to,
      );
      add(
        `room:${night}`,
        `${c.roomType} · ${c.mealPlan} · ${season?.name || "Unpriced season"}`,
        season && roomIndex >= 0 && mealIndex >= 0
          ? season.rates[roomIndex][mealIndex]
          : null,
        rooms.length,
        "room-night",
        night,
      );
      const weekday = new Date(`${night}T00:00:00Z`).getUTCDay();
      if ([0, 5, 6].includes(weekday) && d.weekendRule === "Unconfirmed")
        issue(
          "Confirm the weekend rule: source table says Fri/Sat; source calculation says Sat/Sun. No weekend uplift has been assumed.",
        );
      if (d.weekendRule !== "Unconfirmed") {
        if (!d.weekendEvidence.trim())
          issue(
            "Record the supplier's authoritative weekend rule and its confirmation source.",
          );
        if ((d.weekendRule === "Fri/Sat" ? [5, 6] : [6, 0]).includes(weekday))
          add(
            `weekend:${night}`,
            `Weekend uplift · ${d.weekendRule}`,
            season && roomIndex >= 0 ? season.weekend[roomIndex] : null,
            rooms.length,
            "room-night",
            night,
          );
      }
      for (const [index, room] of rooms.entries()) {
        const extraAdults = Math.max(
          0,
          room.adults + room.childAges.filter((a) => a >= 12).length - 2,
        );
        if (extraAdults > 1)
          issue(
            `Room ${index + 1} allows at most one extra adult aged 12+.`,
            true,
          );
        add(
          "extra-adult",
          `Room ${index + 1} · extra adult 12+ with bed`,
          2400,
          extraAdults,
          "guest-night",
          night,
        );
        const bands: Record<string, number> = {};
        for (const [childIndex, age] of room.childAges.entries()) {
          if (!integer(age, 17)) {
            issue(`Room ${index + 1}: review child ages.`, true);
            continue;
          }
          if (age >= 12) continue;
          const bed =
            c.beds[`${room.id}:${childIndex}`] ||
            (age <= 5 ? "Sharing existing bed" : room.childBeds);
          const key =
            age <= 1
              ? "infant"
              : age <= 5
                ? "young"
                : bed === "With bed"
                  ? "child-bed"
                  : "child-without";
          bands[key] = (bands[key] || 0) + 1;
          add(
            key,
            `Room ${index + 1} · child ${age} · ${bed}`,
            key === "child-bed"
              ? 1600
              : key === "child-without"
                ? 900
                : bed === "With bed"
                  ? null
                  : 0,
            1,
            "child-night",
            night,
          );
        }
        if (room.infants) {
          bands.infant = (bands.infant || 0) + room.infants;
          add(
            "infant",
            `Room ${index + 1} · infant 0–1 · cot`,
            0,
            room.infants,
            "infant-night",
            night,
          );
        }
        if (
          (bands.young || 0) > 2 ||
          (bands.infant || 0) > 1 ||
          (bands["child-bed"] || 0) > 1 ||
          (bands["child-without"] || 0) > 1
        )
          issue(
            `Room ${index + 1} exceeds the card's child/infant category limits.`,
            true,
          );
      }
      if (night === "2026-12-24" || night === "2026-12-31") {
        if (
          !integer(d.galaAdults, p.travelers) ||
          d.galaAdults < p.travelers - (p.children || 0) - (p.infants || 0)
        )
          issue(
            "Review gala-paying adults; all adults in the party must be included.",
            true,
          );
        add(
          `gala:${night}`,
          night === "2026-12-24"
            ? "Christmas Eve gala · mandatory"
            : "New Year gala · mandatory",
          night === "2026-12-24" ? 3500 : 4500,
          d.galaAdults,
          "adult",
          night,
        );
        if (
          (p.children || 0) + (p.infants || 0) > 0 &&
          !d.galaChildrenConfirmed
        )
          issue(
            "Confirm the gala treatment for children and infants; no child gala rate is supplied.",
          );
      }
    }
    for (const extra of accommodationExtras) {
      const count = c.extras[extra.id] || 0;
      if (!integer(count))
        issue(`Use a whole quantity for ${extra.label}.`, true);
      if (extra.minAdults && count) {
        const adults = d.extraAdults[extra.id] ?? 0;
        if (
          count > extra.max! ||
          count > p.travelers ||
          adults < extra.minAdults ||
          adults > count ||
          adults > p.travelers - (p.children || 0) - (p.infants || 0)
        )
          issue(
            `${extra.label}: check the adult minimum, group limit and participating travelers.`,
            true,
          );
      }
      if (extra.capacity && count && count * extra.capacity < p.travelers)
        issue(
          `${extra.label}: ${count} vehicle(s) cover ${count * extra.capacity} passengers, below the party size.`,
          true,
        );
      add(`extra:${extra.id}`, extra.label, extra.rate, count, extra.basis);
    }
    r.trace!.push(
      "Two guests aged 12+ are included per room. Extra adults and child bands never stack on the same guest. Supplements retain their own charging basis.",
    );
  } else if (card.type === "Experience") {
    checkDate(date);
    const option = activityPricing.find((x) => x.id === c.option);
    if (!option) issue("Select a supplied activity option.", true);
    const participants = d.participantGroups.reduce((n, g) => n + g.count, 0);
    if (
      !integer(participants, p.travelers) ||
      participants < 1 ||
      participants !== c.participants
    )
      issue(
        "Participant groups must match the selected participants within the proposal party.",
        true,
      );
    if (
      !integer(c.sessions, 100) ||
      c.sessions < 1 ||
      !integer(c.units, 100) ||
      c.units < 1
    )
      issue("Use whole, positive booked sessions and supplier units.", true);
    if (option?.basis === "unit" && c.units * option.capacity < participants)
      issue(
        `${c.units} units provide ${c.units * option.capacity} places for ${participants} participants.`,
        true,
      );
    if (option)
      add(
        "activity",
        option.name,
        option.rate,
        (option.basis === "person" ? participants : c.units) * c.sessions,
        option.basis === "person" ? "participant-session" : "unit-session",
      );
    if (!d.requestedSession.trim())
      issue(
        "Choose or record the requested session before confirming availability.",
      );
    if (c.extras.transfer && !d.transferCostedElsewhere)
      add(
        "activity-transfer",
        "Activity transfer · supplier rate not supplied",
        null,
        c.extras.transfer,
        "transfer",
      );
    if (c.extras.transfer && d.transferCostedElsewhere)
      r.trace!.push(
        "Transfer is costed elsewhere and excluded from this activity's subtotal.",
      );
    r.trace!.push(
      "Booked sessions multiply the charge. The source's session metadata is not treated as an extra quantity or an hourly rate. Unit capacity is checked separately.",
    );
  } else if (card.type === "Visa") {
    const applicationDate = d.applicationDate;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(applicationDate) ||
      !Number.isFinite(Date.parse(applicationDate)) ||
      new Date(applicationDate).toISOString().slice(0, 10) !== applicationDate
    )
      issue("Enter a valid visa application date.", true);
    else checkDate(applicationDate);
    if (!d.nationality)
      issue(
        "Select the passport nationality before confirming this application.",
      );
    else if (d.nationality !== "Indian")
      issue(
        "This tariff covers Indian passport holders only. A different nationality needs a separate supplier quote.",
        true,
      );
    if (!d.applyFrom.trim())
      issue("Record the application country and confirm it with the supplier.");
    if (!integer(c.participants, p.travelers) || c.participants < 1)
      issue("Review the number of applicants within the proposal party.", true);
    const product = visaProducts.find((x) => x.id === c.option);
    if (!product) issue("Select a supplied visa product.", true);
    const period = applicationDate <= "2026-06-30" ? "current" : "announced";
    product?.[period].forEach((rate, i) =>
      add(
        `visa:${i}`,
        `${visaComponents[i]} · ${period}`,
        rate,
        c.participants,
        "applicant",
      ),
    );
    if (d.express)
      add(
        "express",
        "Express processing · optional",
        4500,
        c.participants,
        "applicant",
      );
    add("document-review", "Document review · included", 0, 1, "case");
    r.trace!.push(
      "The application date selects Current (Apr–Jun) or Announced (Jul–Sep). All four fee components are required; an absent biometrics rate is unresolved.",
      "Cancellation: before biometrics, government fee is refundable and vendor processing is retained; after submission, non-refundable. Full payment at case submission.",
    );
  } else {
    const airport = card.id === "rc-air-2026",
      hire = card.id === "rc-kerala-private-hire";
    const available = airport ? airportVehicles : standardVehicles;
    const vehicle = available.findIndex((x) => x.name === c.vehicle);
    const days = c.endDay - c.startDay + 1;
    if (vehicle < 0) issue("Choose a supplied vehicle category.", true);
    if (
      !integer(c.units, 100) ||
      c.units < 1 ||
      !integer(c.sessions, 100) ||
      c.sessions < 1 ||
      !integer(c.participants, p.travelers) ||
      c.participants < 1
    )
      issue("Review vehicles, trips and passenger counts.", true);
    if (!d.pickup.trim() || !d.dropoff.trim())
      issue("Record the customer pickup and final drop.");
    const seats = airport ? d.seatsPerVehicle : available[vehicle]?.seats;
    if (!seats)
      issue(
        "Confirm seats per vehicle; this airport card does not record capacity.",
      );
    else if (seats * c.units < c.participants + d.staffSeats)
      issue(
        "Passenger and guide/staff seats exceed the selected vehicle capacity.",
        true,
      );
    if (d.bags && d.bagsPerVehicle === null)
      issue("Confirm luggage capacity per vehicle.");
    else if (d.bagsPerVehicle !== null && d.bags > d.bagsPerVehicle * c.units)
      issue("Luggage exceeds the confirmed vehicle capacity.", true);
    if (airport && d.method !== "One way")
      issue("The airport transfer card only supports one-way fares.", true);
    if (!hire && ["Outstation", "Daily hire", "Whole trip"].includes(d.method))
      issue("This card does not supply that transport pricing method.", true);
    for (let day = c.startDay; day <= c.endDay; day++)
      checkDate(dateAt(p.start, day - 1));
    if (d.method === "Local") {
      const pack = transportPackages.find((x) => x.name === c.package);
      if (!pack) issue("Choose a supplied hour/km package.", true);
      add(
        "transport",
        `${pack?.name || "Package"} · ${c.vehicle}`,
        pack?.rates[vehicle] ?? null,
        c.units * c.sessions,
        "vehicle-package",
        date,
      );
      if (pack && c.hours > pack.hours)
        add(
          "extra-hour",
          "Extra hours",
          null,
          (c.hours - pack.hours) * c.units * c.sessions,
          "vehicle-hour",
          date,
        );
      if (pack && c.km > pack.km)
        add(
          "extra-km",
          "Extra distance",
          null,
          (c.km - pack.km) * c.units * c.sessions,
          "vehicle-km",
          date,
        );
    } else if (d.method === "One way") {
      const route = (airport ? airportRoutes : transportRoutes).find(
        (x) => x.name === c.route,
      );
      add(
        "transport",
        `${route?.name || "Unknown route"} · ${c.vehicle}`,
        route?.rates[vehicle] ?? null,
        c.units * c.sessions,
        "vehicle-trip",
        date,
      );
      if (airport && c.km > 40)
        add(
          "extra-km",
          "Distance above the included 40 km",
          null,
          (c.km - 40) * c.units * c.sessions,
          "vehicle-km",
          date,
        );
      if (hire && date >= "2026-12-24" && date <= "2026-12-26")
        add(
          "christmas-transfer",
          "Christmas transfer surcharge",
          500,
          c.units * c.sessions,
          "vehicle-trip",
          date,
        );
    } else if (d.method === "Outstation") {
      if (d.minimumKmPerDay === null)
        issue(
          "Confirm the supplier minimum km per day; enter 0 only when no minimum is confirmed.",
        );
      for (let day = c.startDay; day <= c.endDay; day++) {
        const usage =
          d.dailyUsage[String(day)]?.km ?? (day === c.startDay ? c.km : 0);
        add(
          "outstation",
          `${c.vehicle} · max(planned ${usage} km, minimum ${d.minimumKmPerDay ?? "unconfirmed"})`,
          [14, 20, 22, 45][vehicle] ?? null,
          Math.max(usage, d.minimumKmPerDay ?? 0) * c.units,
          "vehicle-km",
          dateAt(p.start, day - 1),
        );
      }
      charge("driver", "Driver allowance", days * c.units, "vehicle-day");
    } else if (d.method === "Daily hire") {
      for (let day = c.startDay; day <= c.endDay; day++)
        add(
          "daily-hire",
          `${c.vehicle} · daily hire`,
          [5000, 6500, 10000, 16000][vehicle] ?? null,
          c.units,
          "vehicle-day",
          dateAt(p.start, day - 1),
        );
      charge(
        "daily-inclusions",
        "Daily hire fuel/driver/toll inclusion",
        days * c.units,
        "vehicle-day",
      );
    } else if (d.method === "Whole trip") {
      if (
        c.vehicle !== "Van" ||
        c.route !== "3-day Kerala circuit" ||
        days !== 3
      )
        issue(
          "The whole-trip quote covers a Van on the 3-day Kerala circuit only.",
          true,
        );
      add(
        "circuit",
        "3-day Kerala circuit · Van",
        21000,
        c.units,
        "vehicle-trip",
      );
      add("circuit-tolls", "Circuit tolls", 900, c.units, "vehicle");
      add("circuit-parking", "Circuit parking", 300, c.units, "vehicle");
      add("circuit-permit", "Circuit permit · not applicable", 0, 1, "hire");
      r.trace!.push(
        "Whole-trip fare is charged once per vehicle, without a second multiplication by 3 days.",
      );
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.pickupTime))
      issue("Set pickup time to evaluate night charges.");
    else if (!airport && (c.pickupTime >= "22:00" || c.pickupTime < "06:00"))
      add(
        "night-pickup",
        "Night pickup · 22:00–06:00",
        500,
        c.sessions,
        "pickup",
      );
    if (airport)
      Object.entries(airportChargeNames).forEach(([key, label]) =>
        charge(key, label, c.units * c.sessions, "transfer"),
      );
    if (!airport && d.stops)
      charge("stops", "Additional stops", d.stops * c.units, "stop");
    if (d.waitingMinutes)
      charge(
        "waiting",
        "Waiting",
        d.waitingMinutes * c.units,
        "vehicle-minute",
      );
    r.trace!.push(
      `Only ${d.method} pricing is applied. Additional charges retain their recorded pickup, vehicle, day or trip basis.`,
    );
  }
  for (const a of c.adjustments) {
    if (
      !a.label.trim() ||
      !integer(a.quantity) ||
      a.quantity < 1 ||
      !finite(a.amount)
    )
      issue(
        "Give each negotiated charge a description, valid quantity and non-negative amount.",
        true,
      );
    else {
      const row = add(
        `adjustment:${a.id}`,
        a.label,
        a.amount,
        a.quantity,
        "charge",
      );
      if (row) row.overridden = true;
    }
  }
  r.subtotal = Math.round(r.rows.reduce((n, x) => n + x.amount, 0) * 100) / 100;
  const tax = c.taxPercent;
  const validTax = tax !== null && finite(tax, 100);
  r.taxIncludedWithoutBreakdown =
    c.taxBasis === "Included" && tax === null && !!d.taxEvidence.trim();
  r.taxConfirmed =
    !!d.taxEvidence.trim() &&
    (c.taxBasis === "Not applicable" ||
      r.taxIncludedWithoutBreakdown ||
      ((c.taxBasis === "Included" || c.taxBasis === "Added") && validTax));
  if (!r.taxConfirmed)
    issue(
      "Confirm supplier tax treatment and its evidence; missing tax is not zero.",
    );
  r.supplierTax = validTax
    ? c.taxBasis === "Added"
      ? (r.subtotal * tax) / 100
      : c.taxBasis === "Included"
        ? r.subtotal - r.subtotal / (1 + tax / 100)
        : 0
    : 0;
  r.supplierTax = Math.round(r.supplierTax * 100) / 100;
  r.supplierNet =
    c.taxBasis === "Included" ? r.subtotal - r.supplierTax : r.subtotal;
  r.supplierTotal =
    Math.round(
      (r.subtotal + (c.taxBasis === "Added" ? r.supplierTax : 0)) * 100,
    ) / 100;
  if (!d.rateConfirmed || !d.confirmationReference.trim())
    issue(
      "Record supplier rate confirmation and its reference before finalizing this cost.",
    );
  if (!d.availabilityConfirmed)
    issue("Supplier availability is not confirmed or held.");
  if (!finite(c.markup, 100))
    issue("Use a service markup between 0 and 100 percent.", true);
  const additional =
    p.pricing?.marginMode === "service"
      ? p.pricing.serviceMargins[s.id] || 0
      : p.pricing?.marginPercent || 0;
  if (
    (c.markup > 0 || d.sellingOverride) &&
    additional > 0 &&
    !d.allowAdditionalMarkup
  )
    issue(
      "Proposal markup is also set. Confirm that it is additional to this service markup to prevent double charging.",
    );
  r.sell = c.noCharge
    ? 0
    : Math.round(
        r.supplierTotal * (1 + (finite(c.markup, 100) ? c.markup : 0) / 100),
      );
  if (d.sellingOverride && !c.noCharge) {
    if (!d.sellingOverride.reason.trim())
      issue("Record the reason for the negotiated service selling total.");
    if (d.sellingOverride.amount === 0)
      issue("Use the explicit no-charge choice for a zero customer price.");
    r.sell = Math.round(d.sellingOverride.amount);
    r.sellingOverridden = true;
  }
  r.trace!.push(
    "Supplier payable is separate from agency selling price. Supplier tax is not customer tax. Optional services remain outside the included quote.",
  );
  return r;
}
