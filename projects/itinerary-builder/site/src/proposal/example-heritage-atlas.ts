import { withExamplePrices } from "./example-price-breakdown";
import type { PlannerProposal } from "./direction-model";
import type { Service } from "./model";
import { team } from "./team";
import { exampleStayPhotos, exampleVehicles } from "./customer/example-stay-media";

const media = import.meta.env.BASE_URL + "proposal-media/rajasthan/";
const commons = "https://commons.wikimedia.org/wiki/File:";

function photograph(file: string, label: string, title: string, author: string, license: string, bySa = true) {
  const licensePath = license === "CC0" ? "publicdomain/zero/1.0/" : `licenses/${bySa ? "by-sa" : "by"}/${license}/`;
  return {
    src: media + file + ".jpg", label, author,
    source: commons + encodeURIComponent(title.replaceAll(" ", "_")),
    license: license === "CC0" ? license : `CC BY${bySa ? "-SA" : ""} ${license}`,
    licenseUrl: "https://creativecommons.org/" + licensePath,
  };
}

const photos = {
  hawa: photograph("hawa-mahal", "Hawa Mahal, Jaipur", 'Front of the Hawa Mahal ("The Palace of Winds") Jaipur,India. jpg.jpg', "DEEPANKOR BORAH", "4.0"),
  amber: photograph("amber", "Amber Fort above Maota Lake", "Amber Fort, Jaipur, 20191219 0955 9482.jpg", "Jakub Hałun", "4.0"),
  peacock: photograph("peacock", "Peacock Gate at Jaipur City Palace", 'City Palace Jaipur "Peacock Gate" 01.jpg', "Chainwit.", "4.0"),
  ajmer: photograph("ajmer", "Ana Sagar Lake, Ajmer", "Anasagar lake Ajmer.jpg", "Manish Pareek", "3.0"),
  pushkar: photograph("pushkar", "The ghats of Pushkar Lake", "Pushkar, India, Pushkar Lake, Ghats.jpg", "Vyacheslav Argenberg", "4.0", false),
  jodhpur: photograph("mehrangarh", "Mehrangarh Fort, Jodhpur", "Mehrangarh Fort (Jodhpur Fort).jpg", "Sougata Bhar", "4.0"),
  ranakpur: photograph("ranakpur", "The carved halls of Ranakpur Jain Temple", "Interior of the Ranakpur Jain Temple (54347948710).jpg", "Joe deSousa (Mustang Joe)", "CC0"),
  udaipur: photograph("pichola", "Udaipur City Palace from Lake Pichola", "City Palace from Lake Pichola (51728297963).jpg", "Kandukuru Nagarjun", "2.0", false),
};

export const heritagePhotoCredits = Object.values(photos);
export const heritageAtlasPlaces = [
  { name: "Jaipur", note: "Three nights", day: 0, photo: photos.hawa },
  { name: "Ajmer", note: "En route to Pushkar", day: 3, photo: photos.ajmer },
  { name: "Pushkar", note: "One night", day: 3, photo: photos.pushkar },
  { name: "Jodhpur", note: "Two nights", day: 4, photo: photos.jodhpur },
  { name: "Ranakpur", note: "En route to Udaipur", day: 6, photo: photos.ranakpur },
  { name: "Udaipur", note: "Two nights", day: 7, photo: photos.udaipur },
];

function visit(id: string, title: string, description: string, time = "", details: Partial<Service> = {}): Service {
  return { id, title, description, time, type: "Experience", cost: 0, price: 0, image: "", layout: "text", optional: false, internalNote: "", ...details };
}

function drive(id: string, title: string, description: string, time: string, car: keyof typeof exampleVehicles = "mpv") {
  return visit(id, title, description, time, { type: "Transfer", ...exampleVehicles[car] });
}

function stay(id: string, title: string, description: string, checkIn: string, checkOut: string) {
  const place = id.replace(/-stay$/, "") as keyof typeof exampleStayPhotos;
  return visit(id, title, description, "", { type: "Stay", photo: exampleStayPhotos[place],
    customerStay: { checkIn, checkOut, rooms: 1, roomType: "Heritage double", mealPlan: "Breakfast included" } });
}

const itinerary: PlannerProposal = {
  id: "example-rajasthan-heritage-atlas",
  title: "Rajasthan, through its arches",
  destination: "Rajasthan, India",
  client: "Maya and Arjun",
  start: "2027-02-06",
  travelers: 2,
  rooms: 1,
  cover: photos.hawa.src,
  intro: "From Jaipur’s pink latticed windows to evenings on Lake Pichola, follow a road through hill forts, temple towns and the blue lanes of Jodhpur.",
  status: "Ready",
  updated: "2026-11-23T00:00:00.000Z",
  kind: "Trip",
  route: { startCity: "Jaipur", endCity: "Udaipur", stops: [
    { id: "jaipur", city: "Jaipur", nights: 3 },
    { id: "pushkar", city: "Pushkar", nights: 1 },
    { id: "jodhpur", city: "Jodhpur", nights: 2 },
    { id: "udaipur", city: "Udaipur", nights: 2 },
  ] },
  quotedPrice: 172200,
  customerQuote: { itinerary: 164000, tax: 8200, total: 172200 },
  customerContact: team[1],
  inclusions: "Eight nights in one heritage double room with breakfast. Private air-conditioned car and driver, including airport transfers. Guides and admission for the listed fort, palace and temple visits.",
  exclusions: "Flights, travel insurance, lunches, dinners and gratuities. The sunset boat ride is optional and billed separately if you choose it.",
  terms: "A 25% deposit is due once the rooms and arrangements are confirmed. The balance is due 21 days before arrival. The deposit is refundable for cancellations made at least 30 days before arrival. Within seven days of arrival, the full trip price applies.",
  days: [
    { id: "pink-city", title: "First light in the Pink City", location: "Jaipur", description: "Drop your bags, then take your first walk through the old city as the shops open along its pink façades.", services: [
      drive("jaipur-pickup", "Jaipur airport pickup", "Meet your driver at arrivals and ride into the old city.", "", "sedan"),
      stay("jaipur-stay", "Heritage stay in Jaipur", "A quiet courtyard base for three nights.", "2027-02-06", "2027-02-09"),
      visit("hawa", "Hawa Mahal and Bapu Bazaar", "See the Palace of Winds from the street, then browse the textile shops with your guide.", "16:00"),
    ] },
    { id: "amber", title: "Up to Amber Fort", location: "Jaipur", image: photos.amber.src, description: "Head into the hills early, while long morning shadows still cross the sandstone courtyards.", services: [
      visit("amber-fort", "Amber Fort", "Explore the ramparts, gateways and mirrored halls with a local guide.", "09:00"),
      visit("stepwell", "Panna Meena ka Kund", "Pause above the geometric steps of the old water reservoir.", "12:00"),
      visit("jal", "Jal Mahal waterfront", "Stop at the lakeside viewpoint on the way back to Jaipur.", "15:30"),
    ] },
    { id: "peacock", title: "Palace courtyards and sundials", location: "Jaipur", image: photos.peacock.src, description: "Spend the morning on foot in Jaipur’s old city, where each courtyard seems to have a doorway in a different colour.", services: [
      visit("city-palace", "City Palace and Peacock Gate", "Walk through the palace courtyards to the painted gate.", "09:30"),
      visit("jantar-mantar", "Jantar Mantar", "See how the observatory’s monumental instruments track the sky.", "11:30"),
    ] },
    { id: "pushkar", title: "Two lakes in one day", location: "Ajmer → Pushkar", image: photos.pushkar.src, description: "Break the drive in Ajmer at Ana Sagar, then follow the road over the ridge into Pushkar.", services: [
      drive("ajmer-drive", "Private drive via Ajmer", "Leave Jaipur after breakfast and pause at Ana Sagar Lake.", "08:30"),
      stay("pushkar-stay", "Heritage stay in Pushkar", "Spend one night within reach of the old town.", "2027-02-09", "2027-02-10"),
      visit("old-town", "Rangji Temple and Pushkar Lake", "Walk the lanes around the temple and the lake’s ghats as evening falls.", "16:00"),
    ] },
    { id: "jodhpur", title: "A fort above the Blue City", location: "Jodhpur", image: photos.jodhpur.src, description: "Cross the plains to Jodhpur, where Mehrangarh rises above a maze of blue-painted houses.", services: [
      drive("jodhpur-drive", "Private drive to Jodhpur", "Your driver collects you after breakfast, with time for a break en route.", "08:30"),
      stay("jodhpur-stay", "Heritage stay in Jodhpur", "Two nights near the old city.", "2027-02-10", "2027-02-12"),
      visit("fort", "Mehrangarh Fort and Blue City walk", "Tour the fort before winding back down through the old lanes.", "15:00"),
    ] },
    { id: "market", title: "Marble and market stalls", location: "Jodhpur", description: "Start at the quiet marble memorial before heading into town for the bustle of Sardar Market.", services: [
      visit("jaswant", "Jaswant Thada", "Visit the marble cenotaph and its gardens beneath the fort.", "09:00"),
      visit("clock-tower", "Ghanta Ghar and Sardar Market", "Browse the spice stalls clustered around the clock tower.", "16:00"),
    ] },
    { id: "ranakpur", title: "Through the Aravalli hills", location: "Ranakpur → Udaipur", image: photos.ranakpur.src, description: "Leave Jodhpur for the hills and stop among the carved marble pillars of Ranakpur before continuing to Udaipur.", services: [
      drive("aravalli-drive", "Private drive to Udaipur via Ranakpur", "A dedicated car for the day, with time for the temple and lunch along the way.", "08:30"),
      visit("jain-temple", "Ranakpur Jain Temple", "Walk the pillared halls during visitor hours. Bring clothing that covers shoulders and knees.", "12:30"),
      stay("udaipur-stay", "Heritage stay in Udaipur", "Two nights near Lake Pichola.", "2027-02-12", "2027-02-14"),
    ] },
    { id: "pichola", title: "Palaces reflected in Lake Pichola", location: "Udaipur", image: photos.udaipur.src, description: "Take your time in the palace courtyards, then follow the lanes down to the water.", services: [
      visit("udaipur-palace", "Udaipur City Palace", "Explore the palace and its terraces overlooking the lake.", "09:30"),
      visit("pichola-boat", "Sunset boat ride on Lake Pichola", "See the palaces and islands from the water, subject to availability.", "17:00", { optional: true, price: 3600 }),
    ] },
    { id: "departure", title: "One last garden walk", location: "Udaipur", description: "Spend your final morning among the fountains and shaded paths at Saheliyon-ki-Bari.", services: [
      visit("saheliyon", "Saheliyon-ki-Bari", "A short garden visit before the drive to the airport, if your flight timing allows.", "09:00"),
      drive("udaipur-drop", "Private transfer to Udaipur airport", "Pickup is arranged around your departure flight.", "", "sedan"),
    ] },
  ],
};

export const exampleHeritageAtlas = withExamplePrices(itinerary, {
  "jaipur-stay": [30000],
  "pushkar-stay": [8000],
  "jodhpur-stay": [22000],
  "udaipur-stay": [26000],
  "jaipur-pickup": [48000, "Private air-conditioned car and driver, airport transfers included", "Days 1–9", "9 days"],
  "amber-fort": [5000, undefined, undefined, "Guide + entry tickets"],
  "city-palace": [6000, "City Palace and Jantar Mantar", undefined, "Guide + entry tickets"],
  fort: [5000, undefined, undefined, "Guide + entry tickets"],
  "jain-temple": [3000, undefined, undefined, "Guide + entry tickets"],
  "udaipur-palace": [5000, undefined, undefined, "Guide + entry tickets"],
  jaswant: [6000, "Jaswant Thada and Saheliyon-ki-Bari", "Days 6, 9", "Guide + entry tickets"],
});
