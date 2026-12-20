/**
 * V4 · L demo proposal: "Rajasthan heritage — Jaipur and Udaipur", built with L's own model so the builder opens on
 * real content: a party with rooms not decided yet, days with titles, intros and places to go (each with its photo,
 * captioned on the Heritage atlas customer page), one stay, one empty day. Shown on L only.
 */
import type { OperationalProposal, Traveller } from "../l-types";
import type { PlannerDay } from "../direction-model";
import { trip } from "../v4g-ui/demo-proposals";
import { addEntry, entryFromLibrary } from "./l-day-model";
import { library } from "./library";
import { regionByName } from "./regions";

export const lQueryPrefix = "QRY-V4L-";
export const isLExample = (p: Pick<OperationalProposal, "queryId">) => !!p.queryId?.startsWith(lQueryPrefix);

const item = (id: string) => library.find((entry) => entry.id === id)!;
const person = (id: string, category: Traveller["category"], age: number): Traveller => ({ id, name: "", category, age, needs: "" });

export function lRajasthanProposal(): OperationalProposal {
  const travellers = [person("l-a1", "Adult", 38), person("l-a2", "Adult", 36), person("l-a3", "Adult", 64), person("l-c7", "Child", 7)];
  const base = trip({ id: `${lQueryPrefix}RAJ`, client: "Mehta family", start: "2027-02-06" }, "v4l-rajasthan", "Rajasthan heritage — Jaipur and Udaipur", [
    ["Jaipur", "First light in the Pink City", "Drop your bags, then take your first walk through the old city as the shops open along its pink façades."],
    ["Jaipur", "Up to Amber Fort", "Head into the hills early, while long morning shadows still cross the sandstone courtyards."],
    ["Udaipur", "Through the Aravalli hills", "Leave Jaipur for the hills and arrive in Udaipur in time for the lake at dusk."],
    ["Udaipur", "Palaces reflected in Lake Pichola", "Take your time in the palace courtyards, then follow the lanes down to the water."],
    ["Udaipur", "One last garden walk", ""],
  ], travellers, [{ id: "l-pool", travellerIds: travellers.map(({ id }) => id), childBeds: {} }], [], "Rajasthan, India");
  const plan: string[][] = [["raj-hawa-mahal", "raj-bapu-bazaar"], ["raj-amber", "raj-panna-meena", "raj-jal-mahal"], [], ["raj-city-palace-udaipur", "raj-pichola"], []];
  // Round 3: each day leads with its region's photo; the places' photos follow as thumbnails.
  const days = base.days.map((day, i) => plan[i].reduce((current, id) => addEntry(current, entryFromLibrary(item(id))).day,
    { ...day, image: regionByName(day.location)?.image ?? day.image } as PlannerDay));
  // One activity and the arrival transfer, so the other tabs have content too.
  days[0] = addEntry(days[0], entryFromLibrary(item("raj-jai-airport"))).day;
  days[3] = addEntry(days[3], entryFromLibrary(item("raj-boat-pichola"))).day;
  return {
    ...base,
    days,
    route: { startCity: "Bengaluru", endCity: "Bengaluru", stops: [{ id: "jai", city: "Jaipur", nights: 2 }, { id: "udr", city: "Udaipur", nights: 2 }] },
    customerLayout: "heritage-atlas",
    lRoomsPlanned: false,
    lServicesNeeded: ["hotels", "transfers", "activities"],
    l: { ...base.l!, families: [], coverage: { flights: false, hotels: true, transfers: true } },
    intro: "From Jaipur’s pink latticed windows to evenings on Lake Pichola: forts, palaces and lake light for three generations.",
    inclusions: "Four nights with breakfast, a private car with driver, and the sightseeing in the day plan.",
    exclusions: "Flights, lunches and dinners outside the plan, and personal expenses.",
    terms: "A 25% deposit confirms the rooms; the balance is due 21 days before arrival.",
  };
}
