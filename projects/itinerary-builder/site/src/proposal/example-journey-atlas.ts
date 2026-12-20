import type { PlannerProposal } from "./direction-model";
import { exampleCustomerProposal } from "./example-customer-proposal";
import { exampleHeritageAtlas, heritageAtlasPlaces, heritagePhotoCredits } from "./example-heritage-atlas";
import { centerFocus } from "./customer/cover-content";
import { images } from "./model";

export type JourneyPhoto = { src: string; label: string; author?: string; source?: string; license?: string; licenseUrl?: string };
export type JourneyTrip = "rajasthan" | "bali";

const base = import.meta.env.BASE_URL + "proposal-media/";
const commons = "https://commons.wikimedia.org/wiki/File:";
const licenses: Record<string, string> = {
  "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
};

function creditedPhoto(file: string, label: string, title: string, author: string, license = "CC BY-SA 4.0"): JourneyPhoto {
  return {
    src: base + file + ".jpg", label, author, license, licenseUrl: licenses[license],
    source: commons + encodeURIComponent(title.replaceAll(" ", "_")),
  };
}
const photo = (file: string, label: string, title: string, author: string, license?: string) =>
  creditedPhoto("journey/" + file, label, title, author, license);

const extra = {
  hawaStreet: photo("bapu", "Hawa Mahal from the street", "Hawa Mahal RJ.jpg", "Nimeshsharma"),
  stepwell: photo("stepwell", "Panna Meena ka Kund stepwell", "20191219 Panna Meena ka Kund step well, Amber, Jaipur, 1132 9646.jpg", "Jakub Hałun"),
  jal: photo("jal", "Jal Mahal on Man Sagar Lake", "Jal Mahal Palace in Jaipur, 20191218 1427 9226.jpg", "Jakub Hałun"),
  sheesh: photo("sheesh", "The mirrored Sheesh Mahal at Amber", "Sheesh Mahal Amber Jaipur.jpg", "VIJENDRASINGHISKING"),
  jantar: photo("jantar", "Instruments at Jantar Mantar", "Doors of Jantar Mantar.jpg", "Sudipta Maulik"),
  mubarak: photo("mubarak", "Mubarak Mahal, Jaipur City Palace", "City Palace-Jaipur-India0003.JPG", "Diego Delso"),
  camels: photo("pushkar-camel", "Sunset over the Pushkar camel grounds", "Pushkar.- The camel market october 2009.jpg", "Pierre André Leclercq", "CC BY 4.0"),
  rangji: photo("pushkar-temple", "Rangji Temple in Pushkar", "Pushkar, India, Rangji Rangnath Temple.jpg", "Vyacheslav Argenberg", "CC BY 4.0"),
  blueCity: photo("blue-city", "The blue houses of Jodhpur", "Jodhpur the blue city view over the maze of houses India 25Aug2006.jpg", "Everhard van Eimeren"),
  jaswant: photo("jaswant", "Jaswant Thada, Jodhpur", "20191210 Jaswant Thada, Jodhpur 1242 7961.jpg", "Jakub Hałun"),
  rooftops: photo("ghanta", "Jodhpur rooftops and the clock tower", "20191210 Widok z dachu w Dźodhpurze 1556 8059.jpg", "Jakub Hałun"),
  ranakpur: photo("ranakpur-ext", "Ranakpur Jain Temple", "Ranakpur (2002) 19.jpg", "LBM1948"),
  aravalli: photo("aravalli", "Forest roads in the Aravalli hills", "Alwar forest and Aravalli hill range 02.jpg", "Pinakpani"),
  jagMandir: photo("jagmandir", "Jag Mandir on Lake Pichola", "Jag Mandir Palace from above, on Lake Pichola, Udaipur.jpg", "Ashwin Kumar", "CC BY-SA 2.0"),
  gangaur: photo("udaipur-ghat", "Gangaur Ghat, Udaipur", "Gangaur Ghat,Udaipur.jpg", "Avgr8"),
  saheliyon: photo("saheliyon", "Fountains at Saheliyon-ki-Bari", "Saheliyon-ki-Bari (Udaipur, Rajasthan).jpg", "Kshitiz Sikka"),
  seminyakSunset: photo("seminyak-sunset", "Seminyak Beach at sunset", "Seminyak Beach at sunset.jpg", "Christophe95"),
  seminyak: photo("seminyak", "An evening walk on Seminyak Beach", "Pantai Seminyak 1.jpg", "Fitri Penyalai"),
  seminyakBeach: photo("seminyak-beach", "Seminyak Beach looking towards the Bukit Peninsula", "Seminyak Beach.jpg", "Schweigeblick"),
  seminyakShore: photo("seminyak-shore", "The shoreline at Seminyak", "Seminyak Beach 02.jpg", "Christophe95"),
  tanah: photo("tanah", "The rocky shore at Tanah Lot", "Tanah Lot, Bali, Indonesia, 20220827 0959 1118.jpg", "Jakub Hałun"),
  ubudPalace: photo("ubud-palace", "Ubud Palace", "Ubud Palace (2022).jpg", "Chainwit."),
  monkeys: photo("monkey", "Sacred Monkey Forest, Ubud", "Macaca fascicularis, Ubud Monkey Forest, Bali, 20220822 1053 0056.jpg", "Jakub Hałun"),
  canang: photo("canang", "Canang sari offerings", "Canang sari 1.jpg", "Mx. Granger", "CC0"),
  campuhan: photo("campuhan", "Campuhan Ridge walk", "Campuhan ridge walk Ubud Bali 20120827b.jpg", "Tigerente"),
  ubudRice: photo("ubud-rice", "Rice fields north of Ubud", "North ubud rice fields.jpg", "Sgroey"),
  jatiluwih: photo("jatiluwih", "Jatiluwih rice terraces", "Rice fields at Jatiluwih. Bali, Indonesia.JPG", "Paxson Woelber"),
  pool: photo("bali-pool", "A pool above the Ubud valley", "Viceroy - panoramio (1).jpg", "Daria", "CC BY 3.0"),
  sanur: photo("sanur", "Morning on Sanur Beach", "Morning in Sanur Beach, Bali.jpg", "Danangtrihartanto"),
  tirta: photo("tirta", "Spring water at Pura Tirta Empul", "Bali - bathing (Melukat) at Pura Tirta Empul (2025) - img 03.jpg", "Chainwit.", "CC BY 4.0"),
  tegallalang: photo("tegallalang-terraces", "The Tegallalang rice terraces", "Rice terraces in Tegallalang 1.jpg", "Christophe95"),
};

const ubudRiceTerraces = creditedPhoto("ubud-rice-terraces", "Tegallalang rice terraces", "Tegalalang Rice Terraces.jpg", "Freddy eduardo");
const tanahLotSunset = creditedPhoto("tanah-lot", "Sunset at Tanah Lot", "Sunset at Tanah Lot Temple.jpg", "GeoffClarke", "CC BY-SA 3.0");
const baliOwn: JourneyPhoto[] = [
  { src: images.coast, label: "Tanah Lot at sunset" },
  { src: images.stay, label: "Seminyak Family Resort" },
  { src: base + "ubud-retreat.jpg", label: "Ubud Nature Retreat" },
  creditedPhoto("uluwatu-cliff", "Uluwatu Temple on the cliff", "Uluwatu Temple Cliff, Bali.jpg", "Ken Eckert"),
  tanahLotSunset,
  ubudRiceTerraces,
  creditedPhoto("butterfly-garden", "A butterfly in Bali", "Kupu Kupu (Butterfly).jpg", "Tediaguskurniadi"),
  { src: base + "tegallalang.jpg", label: "Tegallalang rice terraces", author: "Philip Nalangan", license: "CC BY 4.0",
    source: commons + "Tegallalang_Rice_Terraces_Bali.jpg", licenseUrl: licenses["CC BY 4.0"] },
  { src: base + "bali-spices.jpg", label: "Balinese spices", author: "Bart Speelman", license: "CC BY 2.0",
    source: commons + "Indonesian_spices.jpg", licenseUrl: "https://creativecommons.org/licenses/by/2.0/" },
];

export const journeyPhotos: JourneyPhoto[] = [...heritagePhotoCredits, ...Object.values(extra), ...baliOwn];
export const baliSampleStops = new Map([["Seminyak", extra.seminyak], ["Ubud", extra.campuhan]]);
// Day-visit photos (Tanah Lot, Tegallalang) only show on V4 · C; B drops photos for stops without a night.
export const baliExampleStops = new Map([["Seminyak", extra.seminyakShore], ["Tanah Lot", tanahLotSunset],
  ["Ubud", extra.ubudRice], ["Tegallalang", extra.tegallalang]]);

const rajasthanGalleries: Record<string, JourneyPhoto[]> = {
  "pink-city": [heritagePhotoCredits[0], extra.mubarak, extra.jal, extra.hawaStreet, extra.jantar, extra.stepwell],
  amber: [extra.stepwell, extra.jal, extra.sheesh],
  peacock: [extra.jantar, extra.sheesh],
  pushkar: [heritagePhotoCredits[3], extra.camels],
  jodhpur: [extra.blueCity, extra.rooftops],
  market: [extra.jaswant, extra.rooftops],
  ranakpur: [extra.aravalli, extra.ranakpur],
  pichola: [extra.jagMandir, extra.gangaur],
  departure: [extra.saheliyon],
};

const baliGalleries: Record<string, JourneyPhoto[]> = {
  arrival: [extra.seminyakSunset, extra.seminyak, extra.seminyakBeach],
  temple: [extra.tanah],
  transfer: [extra.pool],
  terraces: [extra.ubudRice, extra.jatiluwih],
  leisure: [extra.ubudRice, extra.pool],
  departure: [extra.sanur],
};

const withGalleries = (proposal: PlannerProposal, galleries: Record<string, JourneyPhoto[]>): PlannerProposal => ({
  ...proposal,
  days: proposal.days.map((day) => ({
    ...day, image: day.image || galleries[day.id]?.[0]?.src,
    media: galleries[day.id]?.map(({ src, label }) => ({ kind: "photo", src, caption: label })),
  })),
});

// These separately sourced destination photographs are marked as samples until the agency supplies guest photos.
const demoGuests = (places: [string, JourneyPhoto][]) =>
  places.map(([place, picture]) => ({ place, src: picture.src, alt: picture.label, consent: true as const, sample: true as const }));

export const guideExample = withGalleries(exampleCustomerProposal, baliGalleries);
export const guideExampleCoverAlternates = new Map([
  ["Seminyak", extra.canang], ["Tanah Lot", tanahLotSunset], ["Ubud", extra.campuhan], ["Tegallalang", ubudRiceTerraces],
]);
export const heritageExample = withGalleries(exampleHeritageAtlas, rajasthanGalleries);
export const heritageExampleStops = new Map(heritageAtlasPlaces.map(({ name, photo }) =>
  [name, name === "Jaipur" ? extra.hawaStreet : photo] as const));
const rajasthanStopAlternates = new Map([
  ["Jaipur", extra.mubarak], ["Jodhpur", extra.blueCity], ["Ranakpur", extra.ranakpur], ["Udaipur", extra.jagMandir],
]);
export const rajasthanExampleStops = new Map(heritageAtlasPlaces.map(({ name, photo }) =>
  [name, rajasthanStopAlternates.get(name) ?? photo] as const));

const rajasthanGuests = [["Jaipur", extra.hawaStreet], ["Jaipur", extra.jal], ["Pushkar", extra.rangji],
  ["Jodhpur", extra.rooftops], ["Ranakpur", extra.aravalli], ["Jaipur", extra.jantar]] satisfies [string, JourneyPhoto][];
const guestSources = new Set(rajasthanGuests.map(([, picture]) => picture.src));
const rajasthanCover = [heritagePhotoCredits[1], extra.sheesh, extra.gangaur];
const rajasthanJourney = withGalleries(exampleHeritageAtlas, Object.fromEntries(
  Object.entries(rajasthanGalleries).map(([id, gallery]) => [id, gallery.filter(({ src }) => !guestSources.has(src))]),
));

export const journeyAtlasExamples: Record<JourneyTrip, PlannerProposal> = {
  rajasthan: { ...rajasthanJourney, id: "example-journey-atlas-rajasthan",
    title: "Across Rajasthan, from forts to lakes",
    intro: "Start in Jaipur’s pink lanes, cross the Aravalli hills, and finish by Lake Pichola. You’ll have time for Pushkar’s ghats, a walk through Jodhpur’s blue lanes, and a slow morning in Udaipur.",
    cover: rajasthanCover[0].src,
    coverPhotos: rajasthanCover.map(({ src, label }) => ({ src, alt: label, focus: centerFocus })),
    pastGuests: demoGuests(rajasthanGuests) },
  bali: { ...guideExample, id: "example-journey-atlas-bali", cover: extra.jatiluwih.src,
    pastGuests: demoGuests([["Ubud", ubudRiceTerraces], ["Ubud", extra.ubudPalace], ["Ubud", extra.monkeys],
      ["Ubud", extra.campuhan], ["Ubud", extra.tirta], ["Ubud", extra.canang]]) },
};

export const customerTemplateExamples = {
  "trip-guide": guideExample,
  "heritage-atlas": heritageExample,
  "journey-rajasthan": journeyAtlasExamples.rajasthan,
  "journey-bali": journeyAtlasExamples.bali,
};
