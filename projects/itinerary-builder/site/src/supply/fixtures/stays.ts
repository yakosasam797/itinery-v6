import type {
  Amount,
  GuestRule,
  MealPlan,
  RoomType,
  StayPricing,
  SupplierFor,
} from "../types";
import { fixtureCard, fy, range } from "./shared";

export const meals: MealPlan[] = [
  { id: "EP", name: "Room only" },
  { id: "CP", name: "With breakfast" },
  { id: "MAP", name: "Breakfast + one meal" },
  { id: "AP", name: "All meals" },
];

export function roomType(
  id: string,
  name: string,
  baseOccupancy: number,
  maxOccupancy: number,
  maxExtraBeds: number,
): RoomType {
  return { id, name, baseOccupancy, maxOccupancy, maxExtraBeds };
}

export function guestRules(
  roomTypeId: string,
  extraAdult: Amount,
  withBed: Amount,
  withoutBed: Amount,
  childMinAge: number,
  youngChildMinAge: number,
  infant: Amount,
  maxBeds: number,
): GuestRule[] {
  const rules: GuestRule[] = [
    {
      id: "extra-adult",
      category: "adult",
      bed: "extra-bed",
      amount: extraAdult,
      maxPerRoom: maxBeds,
    },
    {
      id: "child-extra-bed",
      category: "child",
      minAge: childMinAge,
      maxAge: 11,
      bed: "extra-bed",
      amount: withBed,
      maxPerRoom: maxBeds,
    },
    {
      id: "child-no-bed",
      category: "child",
      minAge: childMinAge,
      maxAge: 11,
      bed: "no-bed",
      amount: withoutBed,
      maxPerRoom: maxBeds,
    },
    {
      id: "young-child",
      category: "child",
      minAge: youngChildMinAge,
      maxAge: childMinAge - 1,
      bed: "existing-bed",
      amount: 0,
      maxPerRoom: 2,
    },
    {
      id: "infant",
      category: "infant",
      minAge: 0,
      maxAge: 1,
      bed: "cot",
      amount: infant,
      maxPerRoom: 1,
    },
  ];
  return rules.map((rule) => ({
    ...rule,
    id: roomTypeId + "-" + rule.id,
    roomTypeId,
  }));
}

function matrix(
  roomTypes: RoomType[],
  mealPlans: MealPlan[],
  seasons: StayPricing["seasons"],
  values: Amount[][][],
): StayPricing["prices"] {
  return Object.fromEntries(
    roomTypes.map((row, i) => [
      row.id,
      Object.fromEntries(
        mealPlans.map((meal, j) => [
          meal.id,
          Object.fromEntries(
            seasons.map((season, k) => [season.id, values[i][j][k]]),
          ),
        ]),
      ),
    ]),
  );
}

const lakeRooms = [
  roomType("garden-view", "Garden View", 2, 3, 1),
  roomType("sea-view", "Lake View", 2, 3, 1),
  roomType("sea-view-suite", "Lake View Suite", 2, 4, 1),
];
const lakeSeasons = [
  { id: "low", name: "Low", ranges: [range("2026-04-15", "2026-09-30")] },
  {
    id: "shoulder",
    name: "Shoulder",
    ranges: [range("2026-10-01", "2026-12-19")],
  },
  { id: "peak", name: "Peak", ranges: [range("2026-04-01", "2026-04-14"), range("2026-12-20", "2027-03-31")] },
];
const lake: StayPricing = {
  kind: "stay",
  roomTypes: lakeRooms,
  mealPlans: meals,
  seasons: lakeSeasons,
  prices: matrix(lakeRooms, meals, lakeSeasons, [
    [
      [5200, 6400, 8600],
      [6000, 7200, 9400],
      [7100, 8300, 10500],
      [8400, 9600, 11800],
    ],
    [
      [6800, 8200, 11000],
      [7600, 9000, 11800],
      [8700, 10100, 12900],
      [10000, 11400, 14200],
    ],
    [
      [11500, 13800, 18400],
      [12300, 14600, 19200],
      [13400, 15700, 20300],
      [14700, 17000, 21600],
    ],
  ]),
  weekendUplifts: {
    "garden-view": { low: 900, shoulder: 1100, peak: 1600 },
    "sea-view": { low: 1200, shoulder: 1500, peak: 2100 },
    "sea-view-suite": { low: 1800, shoulder: 2200, peak: 3200 },
  },
  guestRules: lakeRooms.flatMap((room) =>
    guestRules(room.id, 2400, 1600, 900, 6, 2, 0, 1),
  ),
  minimumNights: [{ ...range("2026-12-20", "2027-01-02"), nights: 3 }],
  availability: [
    {
      id: "christmas-closed",
      ...range("2026-12-25"),
      treatment: "closed",
      reason: "Resort closed on Christmas Day",
    },
  ],
  supplements: [
    {
      id: "christmas-eve",
      name: "Christmas Eve gala",
      amount: 3500,
      unit: "adult",
      required: true,
      ranges: [range("2026-12-24")],
    },
    {
      id: "new-year",
      name: "New Year gala",
      amount: 4500,
      unit: "adult",
      required: true,
      ranges: [range("2026-12-31")],
    },
    {
      id: "airport-pickup",
      name: "Airport pickup",
      amount: 2200,
      unit: "vehicle",
      required: false,
    },
    {
      id: "airport-drop",
      name: "Airport drop",
      amount: 2200,
      unit: "vehicle",
      required: false,
    },
    {
      id: "early-arrival",
      name: "Early check-in",
      amount: 0,
      unit: "stay",
      required: false,
      onRequest: true,
    },
    {
      id: "laundry",
      name: "Laundry service",
      amount: null,
      unit: "item",
      required: false,
    },
  ],
};
const hillRooms = [
  roomType("deluxe", "Deluxe", 2, 3, 1),
  roomType("premium", "Premium", 2, 3, 1),
  roomType("family-suite", "Family Suite", 4, 6, 2),
];
const hillMeals = meals
  .slice(1)
  .map((meal) =>
    meal.id === "MAP" ? { ...meal, name: "Breakfast + dinner" } : meal,
  );
const hillSeasons = [
  {
    id: "off",
    name: "Off season",
    ranges: [range("2026-06-15", "2026-09-15")],
  },
  { id: "season", name: "High season", ranges: [range("2026-09-16", "2026-11-30")] },
  { id: "winter", name: "Winter", ranges: [] },
];
const hill: StayPricing = {
  kind: "stay",
  roomTypes: hillRooms,
  mealPlans: hillMeals,
  seasons: hillSeasons,
  prices: matrix(hillRooms, hillMeals, hillSeasons, [
    [
      [4500, 5800, null],
      [5400, 6700, null],
      [6200, 7500, null],
    ],
    [
      [5800, 7200, null],
      [6700, 8100, null],
      [7500, 8900, null],
    ],
    [
      [9500, 11800, null],
      [10800, 13100, null],
      [12000, 14300, null],
    ],
  ]),
  guestRules: hillRooms.flatMap((room) =>
    guestRules(room.id, 1800, 1200, null, 5, 0, 0, room.maxExtraBeds),
  ),
  minimumNights: [],
  supplements: [
    {
      id: "heating",
      name: "Heating charge",
      amount: 500,
      unit: "room-night",
      required: true,
      ranges: [],
    },
    {
      id: "permit",
      name: "Permit assistance",
      amount: null,
      unit: "stay",
      required: false,
      onRequest: true,
    },
    {
      id: "bonfire",
      name: "Bonfire",
      amount: 1500,
      unit: "stay",
      required: false,
      onRequest: true,
    },
    {
      id: "airport-pickup",
      name: "Airport pickup",
      amount: 3500,
      unit: "vehicle",
      required: false,
    },
    {
      id: "airport-drop",
      name: "Airport drop",
      amount: 3500,
      unit: "vehicle",
      required: false,
    },
  ],
};
export const referenceStaySuppliers: SupplierFor<"stay">[] = [
  {
    id: "example-lake",
    kind: "stay",
    name: "Example Lake Resort",
    location: "Alleppey",
    city: "Alleppey",
    country: "India",
    description: "Backwater resort with garden and lake-view rooms.",
    inventoryItemIds: [],
    roomTypes: lakeRooms,
    mealPlans: meals,
  },
  {
    id: "example-hill",
    kind: "stay",
    name: "Example Hill Retreat",
    location: "Munnar",
    city: "Munnar",
    country: "India",
    description: "Hill retreat with valley-facing rooms and family suites.",
    inventoryItemIds: [],
    roomTypes: hillRooms,
    mealPlans: hillMeals,
  },
];
export const referenceStayCards = [
  fixtureCard(
    "rc-acc-2627",
    "RC-2026-0114",
    "exhosp",
    "example-lake",
    "Accommodation tariff · 2026–27",
    lake,
    fy,
    {
      tax: { mode: "inclusive" },
      markupPercent: 15,
      source: {
        reference: "Vendor CRM v17-C capture · inclusive supplier tariff",
        confirmed: true,
        illustrative: true,
      },
    },
  ),
  fixtureCard(
    "rc-hill-2627",
    "RC-2026-0119",
    "exhosp",
    "example-hill",
    "Hill Retreat tariff · 2026–27",
    hill,
    fy,
    {
      markupPercent: 15,
      notes:
        "Winter rates and the year of the mandatory heating window await supplier confirmation.",
    },
  ),
];
