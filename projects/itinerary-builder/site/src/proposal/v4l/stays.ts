/**
 * V4 · L stays library for "Add a place to stay": what a staff member recognises a hotel by — one photo, the area,
 * the name, its guest rating, star class and location. Demo seed with invented hotel names, ratings and review
 * counts (no real properties); photos are the repo's demo stay photos. No rate cards here: L adds stays simply and
 * prices them on request (designer, 2026-11-27: “for now don't bring rate card stuff, keep it simple”).
 */
import type { JHotel } from "../v4j/hotel-directory";
import { regionByName } from "./regions";

export interface LStay {
  key: string;
  name: string;
  /** Neighbourhood shown as the small tag over the name, e.g. "Old City". */
  area: string;
  city: string;
  stars: 0 | 3 | 4 | 5;
  /** Guest rating out of 5, and how many reviews it comes from. */
  rating: number;
  reviews: number;
  image?: string;
  kind: string;
  /** Added by staff ("Add your own"). */
  custom?: boolean;
  /** The region, when the city isn't one the regions list knows (a hotel added by hand). */
  region?: string;
  directoryHotel?: JHotel;
}

const media = import.meta.env.BASE_URL + "proposal-media/";
const stay = (file: string) => `${media}stays/${file}.jpg`;

export const lStays: LStay[] = [
  { key: "ls:pink-courtyard", name: "Pink Courtyard Haveli", area: "Old City", city: "Jaipur", stars: 4, rating: 4.6, reviews: 1284, image: stay("jaipur-haveli"), kind: "Heritage haveli" },
  { key: "ls:amber-view", name: "Amber View Palace", area: "Amer Road", city: "Jaipur", stars: 5, rating: 4.8, reviews: 2467, image: stay("jaipur-samode-haveli"), kind: "Palace hotel" },
  { key: "ls:bapu-bazaar-inn", name: "Bazaar Lane Inn", area: "MI Road", city: "Jaipur", stars: 3, rating: 4.2, reviews: 612, image: media + "stay.jpg", kind: "Boutique hotel" },
  { key: "ls:ghatside", name: "Ghatside Haveli", area: "Gangaur Ghat", city: "Udaipur", stars: 4, rating: 4.7, reviews: 1908, image: stay("udaipur-lakeside-haveli"), kind: "Lakeside haveli" },
  { key: "ls:pichola-terrace", name: "Pichola Terrace Hotel", area: "Lal Ghat", city: "Udaipur", stars: 5, rating: 4.5, reviews: 3792, image: stay("udaipur-lake-hotel"), kind: "Heritage hotel" },
  { key: "ls:blue-lanes", name: "Blue Lanes Haveli", area: "Navchokiya", city: "Jodhpur", stars: 4, rating: 4.6, reviews: 980, image: stay("jodhpur-haveli"), kind: "Heritage haveli" },
  { key: "ls:fort-view", name: "Fort View Residency", area: "Clock Tower", city: "Jodhpur", stars: 3, rating: 4.3, reviews: 540, image: stay("jodhpur-singhvi-haveli"), kind: "Guest house" },
  { key: "ls:lake-ghats", name: "Lake Ghats Retreat", area: "Holy Lake", city: "Pushkar", stars: 4, rating: 4.4, reviews: 702, image: stay("pushkar-heritage"), kind: "Heritage hotel" },
  { key: "ls:desert-gate", name: "Desert Gate Palace", area: "Ganahera", city: "Pushkar", stars: 5, rating: 4.7, reviews: 1150, image: stay("pushkar-palace"), kind: "Palace resort" },
  { key: "ls:dal-houseboat", name: "Dal Lake Cedar Houseboats", area: "Dal Lake", city: "Srinagar", stars: 4, rating: 4.6, reviews: 1630, image: media + "reference/manali-valley.jpg", kind: "Houseboat" },
  { key: "ls:chinar-court", name: "Chinar Court Hotel", area: "Boulevard Road", city: "Srinagar", stars: 5, rating: 4.5, reviews: 2210, image: media + "reference/shimla-sunrise.jpg", kind: "Hotel" },
  { key: "ls:snowline", name: "Snowline Lodge", area: "Gondola Road", city: "Gulmarg", stars: 4, rating: 4.4, reviews: 860, image: media + "reference/manali-snow.jpg", kind: "Mountain lodge" },
  { key: "ls:vagator-cliffs", name: "Vagator Cliffs Resort", area: "Vagator", city: "North Goa", stars: 5, rating: 4.8, reviews: 2467, image: media + "coast.jpg", kind: "Beach resort" },
  { key: "ls:fontainhas", name: "Fontainhas Heritage Stay", area: "Panjim", city: "North Goa", stars: 4, rating: 4.5, reviews: 3792, image: media + "stay.jpg", kind: "Heritage hotel" },
  { key: "ls:palolem-palms", name: "Palolem Palms", area: "Palolem", city: "South Goa", stars: 4, rating: 4.7, reviews: 6295, image: stay("seminyak-beachfront"), kind: "Beach resort" },
  { key: "ls:mg-marg", name: "MG Marg Residency", area: "MG Marg", city: "Gangtok", stars: 4, rating: 4.3, reviews: 1120, image: media + "reference/shimla-sunrise.jpg", kind: "Hotel" },
  { key: "ls:tea-estate", name: "Tea Estate Bungalow", area: "Chinnakanal", city: "Munnar", stars: 4, rating: 4.6, reviews: 890, image: media + "butterfly-garden.jpg", kind: "Plantation stay" },
  { key: "ls:ubud-terraces", name: "Terrace Valley Villas", area: "Tegallalang", city: "Ubud", stars: 5, rating: 4.9, reviews: 1880, image: stay("ubud-pool-villa"), kind: "Pool villas" },
  { key: "ls:ubud-garden", name: "Ubud Garden Retreat", area: "Monkey Forest Road", city: "Ubud", stars: 4, rating: 4.5, reviews: 2340, image: stay("ubud-resort"), kind: "Resort" },
  { key: "ls:seminyak-sands", name: "Seminyak Sands", area: "Petitenget", city: "Seminyak", stars: 5, rating: 4.6, reviews: 4105, image: stay("seminyak-resort"), kind: "Beach resort" },
];

/** Where to look: the day's city only, its region (the default: a Jaipur day shows Rajasthan), or everywhere. */
export type StayWhere = "city" | "region" | "all";
export interface StayFilter { stars: (3 | 4 | 5)[]; where: StayWhere }
export const defaultStayFilter: StayFilter = { stars: [], where: "region" };

const inCity = (stay: LStay, near: string) => !!near && (near.toLowerCase().includes(stay.city.toLowerCase()) || stay.city.toLowerCase().includes(near.toLowerCase()));
/** The region a city belongs to ("Jaipur" → "Rajasthan"); unknown places have none. */
export const regionOf = (city: string) => regionByName(city)?.area;

function inScope(stay: LStay, near: string, where: StayWhere) {
  const region = regionOf(near);
  if (where === "all" || !near.trim()) return true;
  if (where === "city") return inCity(stay, near);
  // A place we don't know the region of (typed by hand) can't be narrowed: show everything, its city first.
  return region ? inCity(stay, near) || (stay.region ?? regionOf(stay.city)) === region : true;
}
const matches = (stay: LStay, words: string[], filter: StayFilter) =>
  words.every((word) => `${stay.name} ${stay.area} ${stay.city} ${stay.kind}`.toLowerCase().includes(word))
  && (!filter.stars.length || (stay.stars !== 0 && filter.stars.includes(stay.stars)));
const wordsOf = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** Name, area and city match the words typed; the day's city comes first, then its region; stars narrow further. */
export function searchStays(stays: readonly LStay[], query: string, near: string, filter: StayFilter): LStay[] {
  const words = wordsOf(query);
  return stays
    .filter((stay) => matches(stay, words, filter) && inScope(stay, near, filter.where))
    .map((stay, index) => ({ stay, index, here: inCity(stay, near) ? 1 : 0 }))
    .sort((a, b) => b.here - a.here || a.index - b.index)
    .map(({ stay }) => stay);
}

/** How many more hotels match outside the current scope (for "3 more in other regions · Show all"). */
export function staysElsewhere(stays: readonly LStay[], query: string, near: string, filter: StayFilter): number {
  if (filter.where === "all") return 0;
  const words = wordsOf(query);
  return stays.filter((stay) => matches(stay, words, filter) && !inScope(stay, near, filter.where)).length;
}

/** The hotel record Add hotel's model saves: priced on request, no rate card. */
export function stayHotel(stay: LStay): JHotel {
  if (stay.directoryHotel) return stay.directoryHotel;
  return {
    key: stay.key, name: stay.name, city: stay.city, category: stay.stars ? `${stay.stars}-star ${stay.kind.toLowerCase()}` : stay.kind, contact: { phones: [] },
    roomTypes: [], mealPlans: ["EPAI", "CPAI", "MAPAI", "APAI"],
  };
}
