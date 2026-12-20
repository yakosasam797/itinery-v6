/**
 * V4 · G demo proposals for the stay finder. Two trips with their days and families, and no stays yet,
 * so "Find a stay" is the first step:
 *
 * - "Sikkim & Darjeeling — two families": Gangtok 2 nights, Pelling 1, Darjeeling 2. The designer's test party
 *   (10 travellers · 2 families · 4 rooms) and their room requirement are saved on the proposal.
 * - "Kerala hills — Wayanad and Munnar": Wayanad 1 night, Munnar 2, to exercise the Kerala tariffs.
 *
 * The records are added on G only and hidden on every other version, like E's example records.
 */
import * as base from "../operations-model";
import type { TravelQuery } from "../direction-model";
import type { AssignedRoom, OperationalProposal, Traveller } from "../l-types";
import { isVariantAG, isVariantG, isVariantK, isVariantL, isVariantM, isVariantN, isVariantO, isVariantP, isVariantQ, isVariantR, isVariantS, isVariantT } from "../variant";
import { isLExample, lRajasthanProposal } from "../v4l/demo";
import { isMExample, mRajasthanProposal, withMServicePhotos } from "../v4m/demo";
import { isNExample, nRajasthanProposal } from "../v4n/n-demo";
import { isOExample, oRajasthanProposal } from "../v4o/demo";
import { isPExample, pRajasthanProposal } from "../v4p/demo";
import { isQExample, qRajasthanProposal } from "../v4q/demo";
import { isRExample, rRajasthanProposal, updateRDemoDraft, withRDemoVersions } from "../v4r/demo";
import { isSExample, isTExample, sRajasthanProposal, tRajasthanId } from "../v4s/demo";
import { withKAgeRule } from "../v4k/age-rule";
import type { RoomOccupant, StayRequirementDraft } from "./requirement";

export const gQueryPrefix = "QRY-V4G-";
export const sikkimQueryId = "QRY-V4G-SIKKIM";
export const keralaQueryId = "QRY-V4G-KERALA";

export function isGExample(p: Pick<OperationalProposal, "queryId">): boolean {
  return !!p.queryId?.startsWith(gQueryPrefix);
}

/** G travellers have no names: the agency records family names only (as on E). */
const person = (id: string, category: Traveller["category"], age: number, familyId: string, needs = ""): Traveller =>
  ({ id, name: "", category, age, needs, familyId });

export function trip(query: { id: string; client: string; start: string }, id: string, title: string,
  days: Array<[location: string, title: string, description: string]>, travellers: Traveller[], rooms: AssignedRoom[],
  families: { id: string; name: string; payerTravellerId: string }[], destination: string): OperationalProposal {
  const seed = base.newOperationalProposal({
    destination, kind: "Trip", budget: 0, note: "", initials: "", received: "2026-11-26",
    nights: days.length - 1, travelers: travellers.length, ...query,
  } as TravelQuery);
  const adults = travellers.filter(({ category }) => category === "Adult").length;
  const children = travellers.filter(({ category }) => category === "Child").length;
  const infants = travellers.filter(({ category }) => category === "Infant").length;
  return {
    ...seed,
    id,
    title,
    editMode: "Advanced",
    queryId: query.id,
    status: "Draft",
    updated: "2026-11-26T09:00:00.000Z",
    children,
    infants,
    rooms: rooms.length,
    travelers: travellers.length,
    days: seed.days.slice(0, days.length).map((day, index) => ({
      ...day, location: days[index][0], title: days[index][1], description: days[index][2], services: [],
    })),
    pricing: { marginMode: "overall", marginPercent: 0, serviceMargins: {}, taxPercent: 5 },
    operations: { ...seed.operations!, owner: "Anjali Nair", rateQuotes: {}, ratesReviewed: false },
    l: {
      travellers, rooms, selections: {}, budget: 0, preferences: "",
      coverage: { flights: false, hotels: true, transfers: true },
      families,
      party: { adults, children, infants },
      billing: "lead",
    },
  };
}

/**
 * The designer's test requirement. Family 1: Room 1 = 2 adults + a child of 6 without a bed (CNB);
 * Room 2 = two travellers of 12 and over, on their own. Family 2: Room 1 = 2 adults + a traveller of 12+
 * on an extra bed; Room 2 = 1 adult + a traveller of 12+. Same hotel, rooms near each other per family, CPAI.
 */
export function sikkimProposal(): OperationalProposal {
  const travellers = [
    person("g-f1-a1", "Adult", 41, "f1"),
    person("g-f1-a2", "Adult", 39, "f1"),
    person("g-f1-c6", "Child", 6, "f1"),
    person("g-f1-t14", "Child", 14, "f1"),
    person("g-f1-t13", "Child", 13, "f1"),
    person("g-f2-a1", "Adult", 46, "f2"),
    person("g-f2-a2", "Adult", 44, "f2"),
    person("g-f2-t16", "Child", 16, "f2"),
    person("g-f2-a3", "Adult", 70, "f2"),
    person("g-f2-t15", "Child", 15, "f2"),
  ];
  const rooms: AssignedRoom[] = [
    { id: "g-f1-r1", travellerIds: ["g-f1-a1", "g-f1-a2", "g-f1-c6"], childBeds: { "g-f1-c6": "Without bed" }, familyId: "f1" },
    { id: "g-f1-r2", travellerIds: ["g-f1-t14", "g-f1-t13"], childBeds: { "g-f1-t14": "With bed", "g-f1-t13": "With bed" }, familyId: "f1" },
    { id: "g-f2-r1", travellerIds: ["g-f2-a1", "g-f2-a2", "g-f2-t16"], childBeds: { "g-f2-t16": "With bed" }, familyId: "f2" },
    { id: "g-f2-r2", travellerIds: ["g-f2-a3", "g-f2-t15"], childBeds: { "g-f2-t15": "With bed" }, familyId: "f2" },
  ];
  const p = trip({ id: sikkimQueryId, client: "Bose and Pillai families", start: sikkimStart },
    "v4g-sikkim", "Sikkim & Darjeeling — two families", [
      ["Gangtok", "Arrive in Gangtok", "Drive up from Bagdogra and check in. Evening on MG Marg."],
      ["Gangtok", "Tsomgo Lake and Baba Mandir", "A day trip to the glacial lake at 12,400 ft."],
      ["Pelling", "On to Pelling", "Drive west past Rabdentse to the Kanchenjunga views at Pelling."],
      ["Darjeeling", "Darjeeling", "Down to Darjeeling for two nights in the tea hills."],
      ["Darjeeling", "Tiger Hill sunrise", "Sunrise over Kanchenjunga, the toy train and Batasia Loop."],
      ["Bagdogra", "Fly home", "Breakfast and the drive to Bagdogra airport."],
    ], travellers, rooms, [
      { id: "f1", name: "Bose family", payerTravellerId: "g-f1-a1" },
      { id: "f2", name: "Pillai family", payerTravellerId: "g-f2-a1" },
    ], "Sikkim & Darjeeling, India");
  return {
    ...p,
    intro: "Two families in the eastern Himalaya: Gangtok, a night facing Kanchenjunga in Pelling, then Darjeeling.",
    inclusions: "Five nights with breakfast, a private vehicle for the whole trip and the sightseeing in the day plan.",
    exclusions: "Flights, permits, meals outside the plan and personal expenses.",
    terms: "Confirm with Anjali to check availability and receive the deposit and cancellation terms.",
    stayRequirements: [designerRequirement(p, "Gangtok")],
  };
}

export function keralaProposal(): OperationalProposal {
  const travellers = [
    person("g-k1-a1", "Adult", 38, "k1"),
    person("g-k1-a2", "Adult", 36, "k1"),
    person("g-k1-c8", "Child", 8, "k1"),
    person("g-k1-c4", "Child", 4, "k1"),
    person("g-k2-a1", "Adult", 64, "k2"),
    person("g-k2-a2", "Adult", 61, "k2"),
  ];
  const rooms: AssignedRoom[] = [
    { id: "g-k1-r1", travellerIds: ["g-k1-a1", "g-k1-a2", "g-k1-c8", "g-k1-c4"],
      childBeds: { "g-k1-c8": "With bed", "g-k1-c4": "Without bed" }, familyId: "k1" },
    { id: "g-k2-r1", travellerIds: ["g-k2-a1", "g-k2-a2"], childBeds: {}, familyId: "k2" },
  ];
  return {
    ...trip({ id: keralaQueryId, client: "Nair and Varma families", start: keralaStart },
      "v4g-kerala", "Kerala hills — Wayanad and Munnar", [
        ["Wayanad", "Arrive in Wayanad", "Drive up the Thamarassery ghat to the forests of Wayanad."],
        ["Munnar", "On to Munnar", "A long scenic drive to the tea estates of Munnar."],
        ["Munnar", "Tea country", "Eravikulam National Park and a tea factory visit."],
        ["Kochi", "Fly home", "Down the hills to Kochi airport."],
      ], travellers, rooms, [
        { id: "k1", name: "Nair family", payerTravellerId: "g-k1-a1" },
        { id: "k2", name: "Varma family", payerTravellerId: "g-k2-a1" },
      ], "Kerala, India"),
    intro: "A night in the Wayanad forest, then two in the tea hills of Munnar.",
    inclusions: "Three nights, a private car and the sightseeing in the day plan.",
    exclusions: "Flights, meals outside the plan and personal expenses.",
    terms: "Confirm with Anjali to check availability.",
  };
}

/** Inside the Udaan "Season" window (1 Apr – 30 Jun 2025 on the 2025-2026 sheet). */
export const sikkimStart = "2025-05-12";
/** Inside the 2022-23 Wayanad "Normal tariff" and the Lumino February–March window. */
export const keralaStart = "2023-02-06";

/** The designer's Gangtok requirement for the Sikkim demo. */
function designerRequirement(p: OperationalProposal, destination: string): StayRequirementDraft {
  const adult = (travellerId: string, bed: RoomOccupant["bed"] = "own"): RoomOccupant => ({ travellerId, category: "adult", bed });
  const child = (travellerId: string, age: number, bed: RoomOccupant["bed"]): RoomOccupant => ({ travellerId, category: "child", age, bed });
  const nearby = { kind: "nearby" as const, roomIds: [], note: "", status: "requested" as const };
  return {
    destination,
    dayId: p.days[0].id,
    nights: 2,
    mealPlan: "CPAI",
    sameHotel: true,
    families: [
      { id: "f1", name: "Bose family", requests: [{ ...nearby, id: "f1-nearby" }] },
      { id: "f2", name: "Pillai family", requests: [{ ...nearby, id: "f2-nearby" }] },
    ],
    rooms: [
      { id: "g-f1-r1", familyId: "f1", label: "Room 1", occupants: [adult("g-f1-a1"), adult("g-f1-a2"), child("g-f1-c6", 6, "cnb")] },
      { id: "g-f1-r2", familyId: "f1", label: "Room 2", occupants: [child("g-f1-t14", 14, "own"), child("g-f1-t13", 13, "own")] },
      { id: "g-f2-r1", familyId: "f2", label: "Room 1", occupants: [adult("g-f2-a1"), adult("g-f2-a2"), child("g-f2-t16", 16, "extra-bed")] },
      { id: "g-f2-r2", familyId: "f2", label: "Room 2", occupants: [adult("g-f2-a3"), child("g-f2-t15", 15, "own")] },
    ],
  };
}

/** G shows its demo records next to the stored ones; every other version hides them. */
export function isHiddenRajasthanExample(record: OperationalProposal) {
  if (isTExample(record)) return !isVariantT();
  if (isSExample(record)) return !isVariantS() || isVariantT();
  if (isRExample(record)) return !isVariantR() || isVariantS();
  if (isQExample(record)) return !isVariantQ() || isVariantR();
  if (isPExample(record)) return !isVariantP() || isVariantQ();
  if (isOExample(record)) return !isVariantO() || isVariantP();
  if (isNExample(record)) return !isVariantN() || isVariantO();
  if (isMExample(record)) return !isVariantM() || isVariantN();
  return false;
}

export function withGExamples(records: OperationalProposal[], g = isVariantG()): OperationalProposal[] {
  // V4 · L's demo record is shown on L only; every other version hides it, as G's are hidden before G.
  if (!isVariantL() && records.some(isLExample)) records = records.filter((record) => !isLExample(record));
  // V4 · M shows its own fuller demo instead of L's; L and earlier never show M's.
  const m = isVariantM();
  const n = isVariantN();
  records = records.filter((record) => !isHiddenRajasthanExample(record) && !(m && isLExample(record)));
  if (!g) return records.some(isGExample) ? records.filter((record) => !isGExample(record)) : records;
  const rajasthan = isVariantT() ? (records.some(isTExample) ? [] : [sRajasthanProposal(tRajasthanId, isVariantAG())])
    : isVariantS() ? (records.some(isSExample) ? [] : [sRajasthanProposal()])
    : isVariantR() ? (records.some(isRExample) ? [] : [rRajasthanProposal()])
    : isVariantQ() ? (records.some(isQExample) ? [] : [qRajasthanProposal()])
    : isVariantP() ? (records.some(isPExample) ? [] : [pRajasthanProposal()])
    : isVariantO() ? [oRajasthanProposal()] : n ? [nRajasthanProposal()]
    : m ? [mRajasthanProposal()] : isVariantL() ? [lRajasthanProposal()] : [];
  const missing = [...rajasthan, sikkimProposal(), keralaProposal()].filter((example) =>
    !records.some(({ id, queryId }) => id === example.id || (Boolean(example.queryId) && queryId === example.queryId)));
  const all = (missing.length ? [...missing, ...records] : records).map((record) => m ? withMServicePhotos(record) : record);
  // V4 · K: 12 and over are adults everywhere, so saved 13–16-year-old "children" load as adults.
  if (isVariantR() && !isVariantS()) return all.map((record) => withRDemoVersions(updateRDemoDraft(record)));
  return isVariantK() && !isVariantQ() ? all.map(withKAgeRule) : all;
}
