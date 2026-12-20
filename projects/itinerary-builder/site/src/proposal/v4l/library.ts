/**
 * V4 · L library: what staff can search and add to a day from the side panel. A demo seed for the destinations the
 * lab uses (Rajasthan, Sikkim, Kerala, Bali); in the product this is the agency's own library — places and
 * activities used in earlier proposals and the vendors' services. Each entry carries exactly what the customer
 * template shows: name, a one-line sub-text, the place and one photo. Photos are the repo's demo images only.
 */
export type LKind = "place" | "activity" | "meal" | "transport" | "flight";

export interface LibraryItem {
  id: string;
  kind: LKind;
  name: string;
  /** One line under the name in the customer's day plan. */
  subtext: string;
  /** City or area, for search and the result's pin line. */
  location: string;
  region: "Rajasthan" | "Sikkim" | "Kerala" | "Bali";
  image?: string;
  /** A sensible start time for the plan line. */
  time?: string;
  /** Activities, meals and transport: the price per group (staff only). */
  price?: number;
  vendor?: string;
}

const base = import.meta.env.BASE_URL + "proposal-media/";
const raj = (file: string) => `${base}rajasthan/${file}.jpg`;
const jr = (file: string) => `${base}journey/${file}.jpg`;
const ref = (file: string) => `${base}reference/${file}.jpg`;
const top = (file: string) => `${base}${file}.jpg`;

export const library: LibraryItem[] = [
  // Rajasthan — places to go
  { id: "raj-hawa-mahal", kind: "place", name: "Hawa Mahal", subtext: "The Palace of Winds, seen from the street at golden hour.", location: "Jaipur", region: "Rajasthan", image: raj("hawa-mahal"), time: "16:00" },
  { id: "raj-amber", kind: "place", name: "Amber Fort", subtext: "Ramparts, gateways and mirrored halls above Maota Lake.", location: "Jaipur", region: "Rajasthan", image: raj("amber"), time: "09:00" },
  { id: "raj-jal-mahal", kind: "place", name: "Jal Mahal", subtext: "A palace that seems to float on Man Sagar Lake.", location: "Jaipur", region: "Rajasthan", image: jr("jal"), time: "15:30" },
  { id: "raj-panna-meena", kind: "place", name: "Panna Meena ka Kund", subtext: "Geometric steps of an old water reservoir.", location: "Jaipur", region: "Rajasthan", image: jr("stepwell"), time: "12:00" },
  { id: "raj-jantar", kind: "place", name: "Jantar Mantar", subtext: "Monumental instruments that track the sky.", location: "Jaipur", region: "Rajasthan", image: jr("jantar"), time: "11:30" },
  { id: "raj-city-palace-jaipur", kind: "place", name: "City Palace and Peacock Gate", subtext: "Palace courtyards and the painted gate.", location: "Jaipur", region: "Rajasthan", image: raj("peacock"), time: "09:30" },
  { id: "raj-bapu-bazaar", kind: "place", name: "Bapu Bazaar", subtext: "Textile and jootis stalls in the old city.", location: "Jaipur", region: "Rajasthan", image: jr("jaipur-bazaar"), time: "17:00" },
  { id: "raj-sheesh-mahal", kind: "place", name: "Sheesh Mahal", subtext: "The hall of mirrors inside Amber Fort.", location: "Jaipur", region: "Rajasthan", image: jr("sheesh"), time: "10:30" },
  { id: "raj-pichola", kind: "place", name: "Lake Pichola", subtext: "Palaces and ghats along Udaipur's lake.", location: "Udaipur", region: "Rajasthan", image: raj("pichola"), time: "17:00" },
  { id: "raj-city-palace-udaipur", kind: "place", name: "Udaipur City Palace", subtext: "Terraces and courtyards over the lake.", location: "Udaipur", region: "Rajasthan", image: jr("udaipur-ghat"), time: "09:30" },
  { id: "raj-jagmandir", kind: "place", name: "Jag Mandir", subtext: "An island palace in Lake Pichola.", location: "Udaipur", region: "Rajasthan", image: jr("jagmandir"), time: "16:00" },
  { id: "raj-saheliyon", kind: "place", name: "Saheliyon-ki-Bari", subtext: "Fountains and shaded paths in a royal garden.", location: "Udaipur", region: "Rajasthan", image: jr("saheliyon"), time: "09:00" },
  { id: "raj-mehrangarh", kind: "place", name: "Mehrangarh Fort", subtext: "The fort above Jodhpur's blue lanes.", location: "Jodhpur", region: "Rajasthan", image: raj("mehrangarh"), time: "15:00" },
  { id: "raj-jaswant", kind: "place", name: "Jaswant Thada", subtext: "A marble cenotaph and its gardens.", location: "Jodhpur", region: "Rajasthan", image: jr("jaswant"), time: "09:00" },
  { id: "raj-ghanta-ghar", kind: "place", name: "Ghanta Ghar and Sardar Market", subtext: "Spice stalls around the clock tower.", location: "Jodhpur", region: "Rajasthan", image: jr("ghanta"), time: "16:00" },
  { id: "raj-pushkar-lake", kind: "place", name: "Pushkar Lake", subtext: "Ghats and temples as evening falls.", location: "Pushkar", region: "Rajasthan", image: raj("pushkar"), time: "17:30" },
  { id: "raj-ranakpur", kind: "place", name: "Ranakpur Jain Temple", subtext: "Carved marble halls with 1,444 pillars.", location: "Ranakpur", region: "Rajasthan", image: raj("ranakpur"), time: "12:30" },
  // Rajasthan — activities (bookable, priced)
  { id: "raj-boat-pichola", kind: "activity", name: "Sunset boat ride on Lake Pichola", subtext: "Palaces and islands from the water.", location: "Udaipur", region: "Rajasthan", image: jr("jagmandir"), time: "17:00", price: 3600, vendor: "Lake Pichola Boats" },
  { id: "raj-amber-guide", kind: "activity", name: "Amber Fort with a local guide", subtext: "Guide and entry tickets for the fort.", location: "Jaipur", region: "Rajasthan", image: raj("amber"), time: "09:00", price: 5000, vendor: "Pink City Guides" },
  { id: "raj-camel-pushkar", kind: "activity", name: "Camel ride at the Pushkar dunes", subtext: "An hour on the dunes at sunset.", location: "Pushkar", region: "Rajasthan", image: jr("pushkar-camel"), time: "17:00", price: 2400, vendor: "Desert Trails" },
  { id: "raj-blue-city-walk", kind: "activity", name: "Blue City walking tour", subtext: "Two hours in the old lanes with a guide.", location: "Jodhpur", region: "Rajasthan", image: jr("blue-city"), time: "08:00", price: 1800, vendor: "Marwar Walks" },
  // Rajasthan — meals
  { id: "raj-rooftop-dinner", kind: "meal", name: "Rooftop dinner facing Hawa Mahal", subtext: "Rajasthani thali with a view of the facade.", location: "Jaipur", region: "Rajasthan", image: raj("hawa-mahal"), time: "19:30", price: 4200 },
  { id: "raj-lakeside-lunch", kind: "meal", name: "Lakeside lunch at Ambrai Ghat", subtext: "Lunch by the water, facing the City Palace.", location: "Udaipur", region: "Rajasthan", image: jr("udaipur-ghat"), time: "13:00", price: 3000 },
  // Rajasthan — transport
  { id: "raj-jai-airport", kind: "transport", name: "Jaipur airport pickup", subtext: "Private sedan from arrivals to your hotel.", location: "Jaipur", region: "Rajasthan", image: top("transport/sedan"), time: "11:00", price: 1500, vendor: "Rajputana Cabs" },
  { id: "raj-jai-udr-drive", kind: "transport", name: "Private drive Jaipur → Udaipur", subtext: "Air-conditioned SUV with a driver, about 7 hours.", location: "Jaipur", region: "Rajasthan", image: top("transport/suv"), time: "08:30", price: 9500, vendor: "Rajputana Cabs" },
  { id: "raj-udr-airport", kind: "transport", name: "Udaipur airport drop", subtext: "Private sedan timed to your flight.", location: "Udaipur", region: "Rajasthan", image: top("transport/sedan"), time: "10:00", price: 1200, vendor: "Lakecity Travels" },
  // Rajasthan — flights
  { id: "raj-flight-blr-jai", kind: "flight", name: "Bengaluru → Jaipur", subtext: "Morning flight, about 2 h 40 m.", location: "Jaipur", region: "Rajasthan", time: "06:10" },
  { id: "raj-flight-udr-blr", kind: "flight", name: "Udaipur → Bengaluru", subtext: "Afternoon flight, about 2 h 20 m.", location: "Udaipur", region: "Rajasthan", time: "14:05" },

  // Sikkim — the repo has no Sikkim photos; mountain photos stand in for the demo.
  { id: "sik-tsomgo", kind: "place", name: "Tsomgo Lake", subtext: "A glacial lake at 12,400 ft, ringed by prayer flags.", location: "Gangtok", region: "Sikkim", image: ref("manali-snow"), time: "09:00" },
  { id: "sik-mg-marg", kind: "place", name: "MG Marg", subtext: "Gangtok's car-free promenade of cafés and shops.", location: "Gangtok", region: "Sikkim", image: ref("shimla-sunrise"), time: "18:00" },
  { id: "sik-rumtek", kind: "place", name: "Rumtek Monastery", subtext: "The seat of the Karmapa, above the valley.", location: "Gangtok", region: "Sikkim", image: ref("manali-valley"), time: "10:30" },
  { id: "sik-pemayangtse", kind: "place", name: "Pemayangtse Monastery", subtext: "One of Sikkim's oldest monasteries.", location: "Pelling", region: "Sikkim", image: ref("manali-valley"), time: "09:30" },
  { id: "sik-tiger-hill", kind: "place", name: "Tiger Hill sunrise", subtext: "Kanchenjunga turning pink at first light.", location: "Darjeeling", region: "Sikkim", image: ref("shimla-sunrise"), time: "04:30" },
  { id: "sik-toy-train", kind: "activity", name: "Darjeeling toy train joyride", subtext: "The heritage loop to Ghum and back.", location: "Darjeeling", region: "Sikkim", image: ref("manali-valley"), time: "10:40", price: 1600, vendor: "DHR" },
  { id: "sik-ropeway", kind: "activity", name: "Gangtok ropeway", subtext: "A cable car over the town and the valley.", location: "Gangtok", region: "Sikkim", image: ref("manali-snow"), time: "15:00", price: 900, vendor: "Gangtok Ropeway" },
  { id: "sik-ixb-gangtok", kind: "transport", name: "Bagdogra → Gangtok", subtext: "Private Innova with a driver, about 4 hours.", location: "Gangtok", region: "Sikkim", image: top("transport/mpv"), time: "12:00", price: 4800, vendor: "Himalayan Wheels" },
  { id: "sik-flight-blr-ixb", kind: "flight", name: "Bengaluru → Bagdogra", subtext: "Morning flight, about 2 h 50 m.", location: "Gangtok", region: "Sikkim", time: "07:00" },

  // Kerala
  { id: "ker-munnar-tea", kind: "place", name: "Munnar tea estates", subtext: "Rolling tea hills and the plantation museum.", location: "Munnar", region: "Kerala", image: top("butterfly-garden"), time: "10:00" },
  { id: "ker-mattupetty", kind: "place", name: "Mattupetty Dam", subtext: "A lake among the hills, with boating.", location: "Munnar", region: "Kerala", image: top("coast"), time: "15:00" },
  { id: "ker-edakkal", kind: "place", name: "Edakkal Caves", subtext: "Neolithic carvings on a hilltop.", location: "Wayanad", region: "Kerala", image: top("temple"), time: "09:30" },
  { id: "ker-kathakali", kind: "activity", name: "Kathakali performance", subtext: "An hour of classical dance-drama.", location: "Munnar", region: "Kerala", image: top("temple"), time: "17:00", price: 1200, vendor: "Punarjani" },
  { id: "ker-sadya", kind: "meal", name: "Kerala sadya lunch", subtext: "A traditional meal on a banana leaf.", location: "Munnar", region: "Kerala", image: top("coast"), time: "13:00", price: 1600 },

  // Bali
  { id: "bal-tanah-lot", kind: "place", name: "Tanah Lot", subtext: "A sea temple on a rock, best at sunset.", location: "Tabanan", region: "Bali", image: top("tanah-lot"), time: "17:30" },
  { id: "bal-tegallalang", kind: "place", name: "Tegallalang rice terraces", subtext: "Terraced paddies north of Ubud.", location: "Ubud", region: "Bali", image: top("tegallalang"), time: "08:30" },
  { id: "bal-ubud-palace", kind: "place", name: "Ubud Palace", subtext: "The royal palace in the heart of Ubud.", location: "Ubud", region: "Bali", image: jr("ubud-palace"), time: "16:00" },
  { id: "bal-tirta", kind: "place", name: "Tirta Empul", subtext: "Holy spring water temple.", location: "Ubud", region: "Bali", image: jr("tirta"), time: "10:00" },
  { id: "bal-uluwatu", kind: "place", name: "Uluwatu cliff temple", subtext: "Cliff-top temple above the Indian Ocean.", location: "Uluwatu", region: "Bali", image: top("uluwatu-cliff"), time: "17:00" },
  { id: "bal-monkey", kind: "place", name: "Sacred Monkey Forest", subtext: "Forest temples and long-tailed macaques.", location: "Ubud", region: "Bali", image: jr("monkey"), time: "11:00" },
  { id: "bal-kecak", kind: "activity", name: "Kecak fire dance at Uluwatu", subtext: "A sunset performance on the cliff.", location: "Uluwatu", region: "Bali", image: top("uluwatu-cliff"), time: "18:00", price: 2200, vendor: "Uluwatu Temple" },
  { id: "bal-spice-class", kind: "activity", name: "Balinese cooking class", subtext: "Market visit and a cooking lesson.", location: "Ubud", region: "Bali", image: top("bali-spices"), time: "09:00", price: 3800, vendor: "Ubud Kitchen" },
];

/**
 * What is already on a day, by name: its place lines and its services (activities, meals, transfers, flights).
 * The search panel marks these "Added" so the same place isn't added twice by accident.
 */
export function namesOnDay(day: { plan?: { title: string; serviceId?: string }[]; services: { title: string }[] }): Set<string> {
  const key = (name: string) => name.trim().toLowerCase();
  return new Set([...(day.plan ?? []).filter(({ serviceId }) => !serviceId).map(({ title }) => key(title)), ...day.services.map(({ title }) => key(title))].filter(Boolean));
}
export const isOnDay = (names: Set<string>, item: Pick<LibraryItem, "name">) => names.has(item.name.trim().toLowerCase());

/** Search one kind: the day's place first, then the trip's region, then everything; name, place and sub-text match. */
export function searchLibrary(items: readonly LibraryItem[], kind: LKind, query: string, near: string): LibraryItem[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const place = near.trim().toLowerCase();
  const region = items.find((item) => place && (item.location.toLowerCase() === place || place.includes(item.location.toLowerCase())))?.region;
  const score = (item: LibraryItem) => {
    const here = place && (place.includes(item.location.toLowerCase()) || item.location.toLowerCase().includes(place)) ? 2 : 0;
    return here + (region && item.region === region ? 1 : 0);
  };
  return items
    .filter((item) => item.kind === kind)
    .filter((item) => words.every((word) => `${item.name} ${item.location} ${item.subtext} ${item.region}`.toLowerCase().includes(word)))
    .map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ item }) => item);
}

/** Demo Rajasthan hotels (invented names, no contact numbers; the rate cards and Vendors seed cover Sikkim and Kerala only). No rate card: priced on request. */
export const lHotels: import("../v4j/hotel-directory").JHotel[] = [
  { key: "l:pink-courtyard", name: "Pink Courtyard Haveli", city: "Jaipur", region: "Rajasthan", category: "Heritage haveli", contact: { name: "Reservations", phones: [] },
    roomTypes: [{ id: "deluxe", name: "Deluxe Room" }, { id: "suite", name: "Haveli Suite" }], mealPlans: ["EPAI", "CPAI", "MAPAI"] },
  { key: "l:old-city-inn", name: "Old City Heritage Inn", city: "Jaipur", region: "Rajasthan", category: "Heritage hotel", contact: { name: "Front office", phones: [] },
    roomTypes: [{ id: "classic", name: "Classic Room" }], mealPlans: ["CPAI", "MAPAI"] },
  { key: "l:ghatside-haveli", name: "Ghatside Haveli", city: "Udaipur", region: "Rajasthan", category: "Lakeside haveli", contact: { name: "Reservations", phones: [] },
    roomTypes: [{ id: "lake-view", name: "Lake View Room" }, { id: "deluxe", name: "Deluxe Room" }], mealPlans: ["EPAI", "CPAI", "MAPAI"] },
  { key: "l:pichola-terrace", name: "Pichola Terrace Hotel", city: "Udaipur", region: "Rajasthan", category: "Heritage hotel", contact: { name: "Front office", phones: [] },
    roomTypes: [{ id: "deluxe", name: "Deluxe Lake Facing" }], mealPlans: ["CPAI", "MAPAI"] },
];
