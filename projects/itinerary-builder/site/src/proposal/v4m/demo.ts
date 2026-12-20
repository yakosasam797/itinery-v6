/**
 * V4 · M demo proposal: the L Rajasthan trip filled out so the one-timeline builder opens on a whole itinerary —
 * the flight in and out, both stays (one booked, one still to book), the arrival and the drive between the cities,
 * places, an activity, two meals and a note for the customer. Shown on M only.
 */
import type { OperationalProposal } from "../l-types";
import { addJHotel } from "../v4j/add-hotel";
import { flightService } from "../v4l/l-flight-panel";
import { addEntry, addFlightToDay, entryFromLibrary, setBooking, setCustomerNote } from "../v4l/l-day-model";
import { lRajasthanProposal } from "../v4l/demo";
import { library } from "../v4l/library";
import { lStays, stayHotel } from "../v4l/stays";
import { applyLParty, lPartyFromProposal, planRooms } from "../v4l/l-travellers-model";

export const mQueryPrefix = "QRY-V4M-";
export const isMExample = (p: Pick<OperationalProposal, "queryId">) => !!p.queryId?.startsWith(mQueryPrefix);

const item = (id: string) => entryFromLibrary(library.find((entry) => entry.id === id)!);
const hotel = (key: string) => lStays.find((stay) => stay.key === key)!;
const media = import.meta.env.BASE_URL + "proposal-media/";

/** The demo's meals and boat ride, each with a photo of its own (designer 2026-11-28). */
const servicePhotos: Record<string, string> = {
  "Rooftop dinner facing Hawa Mahal": `${media}services/rajasthani-thali.jpg`,
  "Lakeside lunch at Ambrai Ghat": `${media}services/lakeside-lunch.jpg`,
  "Sunset boat ride on Lake Pichola": `${media}services/pichola-boat.jpg`,
};

/** A saved copy of the demo from before those photos: fill them where the row still has none. */
export function withMServicePhotos(p: OperationalProposal): OperationalProposal {
  if (!isMExample(p)) return p;
  const fill = (s: OperationalProposal["days"][number]["services"][number]) =>
    servicePhotos[s.title] && !s.image && !s.photo ? { ...s, image: servicePhotos[s.title], photo: servicePhotos[s.title] } : s;
  return { ...p, days: p.days.map((day) => ({ ...day, services: day.services.map(fill) })) };
}

export function mRajasthanProposal(): OperationalProposal {
  const l = lRajasthanProposal();
  let p: OperationalProposal = { ...l, id: "v4m-rajasthan", queryId: `${mQueryPrefix}RAJ` };
  // Every day leads with its own photo, never the one before it in the same city (the customer page shows the same
  // one): Jaipur → Hawa Mahal, Amber; Udaipur → Lake Pichola, Gangaur Ghat, Saheliyon-ki-Bari.
  const photoOf = (id: string) => library.find((entry) => entry.id === id)?.image ?? "";
  const heroes = [photoOf("raj-hawa-mahal"), photoOf("raj-amber"), photoOf("raj-pichola"), photoOf("raj-city-palace-udaipur"), photoOf("raj-saheliyon")];
  let days = p.days.map((day, n) => heroes[n] ? { ...day, image: heroes[n] } : day);
  days[0] = addFlightToDay(days[0], flightService({ dayId: days[0].id, from: "Bengaluru", to: "Jaipur", departs: "06:10", arrives: "08:50", flight: "IndiGo 6E 2131", booking: { booked: true } }, "m-flight-in"));
  days[0] = addEntry(days[0], item("raj-rooftop-dinner")).day;
  days[1] = setCustomerNote(days[1], "Amber Fort has steep ramps: comfortable shoes help, and Grandpa can take the jeep up.");
  days[2] = addEntry(days[2], item("raj-jai-udr-drive")).day;
  days[3] = addEntry(days[3], item("raj-lakeside-lunch")).day;
  days[4] = addEntry(days[4], item("raj-udr-airport")).day;
  days[4] = addFlightToDay(days[4], flightService({ dayId: days[4].id, from: "Udaipur", to: "Bengaluru", departs: "14:05", arrives: "16:25", flight: "IndiGo 6E 6173", booking: { booked: false } }, "m-flight-out"));
  // A place's thumbnail is never its day's lead photo: a second photo of the same subject where the library has one
  // (Hawa Mahal from the street, the mirrored hall inside Amber, the City Palace from the lake, Jag Mandir on the
  // lake). The meals and the boat ride get photos of their own (designer 2026-11-28: "put images for the flight and
  // meal"): a Rajasthani thali, a lakeside terrace on Pichola, a boat along the City Palace ghats.
  const thumbs: Record<string, string> = {
    "Hawa Mahal": `${media}journey/bapu.jpg`, "Amber Fort": photoOf("raj-sheesh-mahal"),
    // Critic r2 #10: no City Palace thumb on Day 4 — the only other photo of it is Day 3's lead (Lake Pichola).
    "Lake Pichola": photoOf("raj-jagmandir"),
  };
  days = days.map((day) => ({
    ...day,
    plan: day.plan?.map((line) => thumbs[line.title] ? { ...line, image: thumbs[line.title] } : line),
    services: day.services.map((service) => servicePhotos[service.title] ? { ...service, image: servicePhotos[service.title], photo: servicePhotos[service.title] } : service),
  }));
  p = { ...p, days };
  // Rooms from the headcount, as Add hotel does when they are not decided yet.
  p = applyLParty(p, planRooms(lPartyFromProposal(p)));
  const stays: [string, number, string][] = [["ls:pink-courtyard", 0, "Deluxe Room"], ["ls:ghatside", 2, "Lake View Room"]];
  const ids: string[] = [];
  for (const [key, dayIndex, roomTypeName] of stays) {
    const stay = hotel(key);
    const { proposal, serviceId } = addJHotel(p, { hotel: stayHotel(stay), dayId: p.days[dayIndex].id, nights: 2, roomTypeName, mealPlan: "CPAI", optionIds: [], quotedTotal: null });
    p = { ...proposal, days: proposal.days.map((day) => ({ ...day, services: day.services.map((s) => s.id === serviceId ? { ...s, photo: stay.image, image: stay.image ?? "" } : s) })) };
    ids.push(serviceId);
  }
  p = setBooking(p, ids[0], { booked: true, confirmation: "RJ-48213" }, "2027-01-10T10:00:00.000Z");
  p = setBooking(p, ids[1], { booked: false });
  p = setBooking(p, "m-flight-in", { booked: true });
  p = setBooking(p, "m-flight-out", { booked: false });
  return {
    ...p,
    lRoomsPlanned: true,
    lStaffNotes: { [p.days[2].id]: "Driver Mahesh picks up at 08:30; lunch stop at Ajmer is optional." },
  };
}
