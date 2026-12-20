import type {
  Amount,
  SupplierFor,
  TransportCharge,
  TransportPricing,
  Vehicle,
} from "../types";
import { fixtureCard, winter } from "./shared";

function fleet(
  prefix: string,
  coachSeats: number,
  coachBags: number,
): Vehicle[] {
  return [
    ["sedan", "Sedan", "Dzire or equivalent", 3, 2],
    ["muv", "MUV", "Innova or equivalent", 6, 3],
    ["van", "Van", "12-seat AC van", 12, 10],
    ["coach", "Coach", coachSeats + "-seat AC coach", coachSeats, coachBags],
  ].map(([id, name, model, seats, bags]) => ({
    id: prefix + "-" + id,
    name: String(name),
    model: String(model),
    seats: Number(seats),
    bags: Number(bags),
    airConditioned: true,
  }));
}

function prices<T>(vehicles: Vehicle[], values: T[]): Record<string, T> {
  return Object.fromEntries(
    vehicles.map(({ id }, index) => [id, values[index]]),
  );
}

function charge(
  id: string,
  name: string,
  treatment: TransportCharge["treatment"],
  paidBy: TransportCharge["paidBy"] = "agency",
  routeIds?: string[],
): TransportCharge {
  return { id, name, treatment, paidBy, routeIds, unit: "hire", amount: null };
}

const standardCharges = [
  charge("fuel", "Fuel", "included"),
  charge("toll", "Toll", "actual"),
  charge("parking", "Parking", "actual"),
  charge("permit", "Permit", "not-applicable"),
];
const coverageAreas = [
  "Kochi",
  "Fort Kochi",
  "Munnar",
  "Thekkady",
  "Alleppey",
  "Kerala",
];
const defaults = {
  kind: "transport" as const,
  coverageAreas,
  roundKmUp: true,
  billableDayMethod: "calendar" as const,
  timezone: "Asia/Kolkata",
  requiredChargeNames: ["Fuel", "Toll", "Parking", "Permit"],
};
const cityFleet = fleet("city", 35, 30);
const localFleet = fleet("local", 27, 20);
const roadFleet = fleet("road", 27, 20);
const coastFleet = fleet("coast", 35, 30).slice(2);
const fixed: TransportPricing = {
  ...defaults,
  method: "fixed-transfer",
  vehicles: cityFleet,
  requiredChargeNames: [...defaults.requiredChargeNames, "Night pickup"],
  routes: [
    ["route-1", "Kochi Airport", "Kochi Hotel", [1500, 2000, 3500, 7000]],
    ["route-2", "Kochi Airport", "Munnar", [4500, 5500, 8500, 14000]],
    ["route-3", "Munnar", "Thekkady", [3500, 4500, 7000, 12000]],
    [
      "route-fort-kochi",
      "Kochi Airport",
      "Fort Kochi hotel",
      [1800, 2400, 4000, 7500],
    ],
    ["route-resort", "Kochi Airport", "Kochi Resort", [2200, 2900, 4800, 8000]],
    ["route-return", "Kochi Hotel", "Kochi Airport", [1500, 2000, 3500, 7000]],
  ].map(([id, from, to, amounts]) => ({
    id: String(id),
    from: String(from),
    to: String(to),
    prices: prices(cityFleet, amounts as Amount[]),
  })),
  charges: [
    {
      id: "night",
      name: "Night pickup",
      treatment: "fixed",
      amount: 500,
      unit: "vehicle",
      paidBy: "agency",
      trigger: { kind: "night-pickup", from: "22:00", to: "06:00" },
    },
    charge("fuel", "Fuel", "included"),
    charge("toll", "Toll", "actual", "agency", ["route-2", "route-3"]),
    charge("toll-local", "Toll", "not-applicable", "agency", [
      "route-1",
      "route-fort-kochi",
      "route-resort",
      "route-return",
    ]),
    charge("parking", "Parking", "included", "agency", [
      "route-1",
      "route-2",
      "route-fort-kochi",
      "route-resort",
    ]),
    charge("parking-other", "Parking", "not-applicable", "agency", [
      "route-3",
      "route-return",
    ]),
    charge("permit", "Permit", "not-applicable"),
  ],
};
const local: TransportPricing = {
  ...defaults,
  method: "local-package",
  vehicles: localFleet,
  charges: standardCharges,
  excessRule: "both",
  packages: [
    {
      id: "half",
      name: "4 hr / 40 km",
      hours: 4,
      km: 40,
      prices: prices(localFleet, [1800, 2500, 4000, 7000]),
    },
    {
      id: "full",
      name: "8 hr / 80 km",
      hours: 8,
      km: 80,
      prices: prices(localFleet, [3000, 4200, 6500, 11000]),
    },
    {
      id: "extended",
      name: "12 hr / 120 km",
      hours: 12,
      km: 120,
      prices: prices(localFleet, [4200, 6000, 8500, 15000]),
    },
  ],
  excessRates: prices(localFleet, [
    { extraKm: 20, extraHour: 300 },
    { extraKm: 25, extraHour: 400 },
    { extraKm: 30, extraHour: 500 },
    { extraKm: 50, extraHour: 800 },
  ]),
};
const road: TransportPricing = {
  ...defaults,
  method: "outstation-km",
  vehicles: roadFleet,
  minimumRule: "pooled",
  garageKm: 0,
  emptyReturnKm: 0,
  charges: standardCharges.map((row) =>
    row.id === "permit" ? { ...row, treatment: "actual" } : row,
  ),
  rates: prices(roadFleet, [
    { ratePerKm: 14, minKmPerDay: 250, driverPerDay: 400 },
    { ratePerKm: 20, minKmPerDay: 250, driverPerDay: 500 },
    { ratePerKm: 22, minKmPerDay: 250, driverPerDay: 500 },
    { ratePerKm: 45, minKmPerDay: 300, driverPerDay: 800 },
  ]),
};
const coast: TransportPricing = {
  ...defaults,
  method: "daily-hire",
  vehicles: coastFleet,
  charges: standardCharges,
  excessRule: "both",
  coverageAreas: ["Kochi", "Bengaluru", "Mysuru", "Coorg"],
  carryUnusedKm: false,
  carryUnusedHours: false,
  rates: prices(coastFleet, [
    { pricePerDay: 10000, includedKmPerDay: 200, includedHoursPerDay: 10 },
    { pricePerDay: 16000, includedKmPerDay: 200, includedHoursPerDay: 10 },
  ]),
  excessRates: prices(coastFleet, [
    { extraKm: 30, extraHour: 500 },
    { extraKm: 50, extraHour: 800 },
  ]),
};

function transportSupplier(
  id: string,
  name: string,
  location: string,
  description: string,
  vehicles: Vehicle[],
): SupplierFor<"transport"> {
  return {
    id,
    kind: "transport",
    name,
    location,
    city: "Kochi",
    country: "India",
    description,
    inventoryItemIds: [],
    vehicles,
  };
}

export const referenceTransportSuppliers = [
  transportSupplier(
    "cityride-fixed",
    "Kochi fixed transfers",
    "Kochi",
    "Directional airport and intercity transfers.",
    cityFleet,
  ),
  transportSupplier(
    "kochi-local-duty",
    "Kochi local sightseeing",
    "Kochi",
    "Private duty packages by time and distance.",
    localFleet,
  ),
  transportSupplier(
    "kerala-road-hire",
    "Kerala outstation transport",
    "Kerala",
    "Kilometre tariffs for multi-day outstation trips.",
    roadFleet,
  ),
  transportSupplier(
    "south-coast-daily",
    "Van and coach daily hire",
    "Kerala",
    "Private daily van and coach hire across South India.",
    coastFleet,
  ),
];

const tax = { mode: "inclusive", ratePercent: 5 } as const;
export const referenceTransportCards = [
  fixtureCard(
    "rc-cityride-fixed",
    "RC-CITY-FIXED",
    "cityride",
    "cityride-fixed",
    "Kochi airport and intercity transfers",
    fixed,
    winter,
    { tax },
  ),
  fixtureCard(
    "rc-local-cabs",
    "RC-LOCAL-DUTY",
    "kochi-local-cabs",
    "kochi-local-duty",
    "Kochi local duty packages",
    local,
    winter,
    { tax },
  ),
  fixtureCard(
    "rc-road-trips",
    "RC-ROAD-KM",
    "kerala-road-trips",
    "kerala-road-hire",
    "Kerala outstation kilometre tariff",
    road,
    winter,
    { tax },
  ),
  fixtureCard(
    "rc-south-coast",
    "RC-COAST-DAILY",
    "south-coast-coaches",
    "south-coast-daily",
    "South India coach day hire",
    coast,
    winter,
    { tax },
  ),
];
