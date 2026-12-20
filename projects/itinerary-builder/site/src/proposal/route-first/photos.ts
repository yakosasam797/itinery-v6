import munnar from "../../../../../../apps/lab/src/topics/itinerary-builder/variations/v7/media/munnar-tea-hills.webp";
import munnarLake from "../../../../../../apps/lab/src/topics/itinerary-builder/variations/v7/media/munnar-mattupetty.webp";
import thekkady from "../../../../../../apps/lab/src/topics/itinerary-builder/variations/v7/media/thekkady-lake.webp";
import alappuzha from "../../../../../../apps/lab/src/topics/itinerary-builder/variations/v7/media/alappuzha-houseboats.webp";
import kovalam from "./kovalam-lighthouse.webp";
import type { PhotoAttribution } from "../customer/customer-itinerary";

const commons = "https://commons.wikimedia.org/wiki/File:";
const shareAlike = { license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" };

export const routePhotoCredits: PhotoAttribution[] = [
  { src: munnar, label: "Munnar tea gardens", author: "Sajith1sas", source: commons + "Munnar_Tea_gardens.jpg", ...shareAlike },
  { src: munnarLake, label: "Tea hills near Mattupetty", author: "Aamir Khan", source: commons + "Tea_plantation_@Munnar.jpg", ...shareAlike },
  { src: thekkady, label: "Periyar Lake", author: "Kir360", source: commons + "Thekkady_Lake.jpg", ...shareAlike },
  { src: alappuzha, label: "Alappuzha houseboats", author: "BgbwikiV4", source: commons + "Alappuzha_Houseboats.jpg",
    license: "CC0 1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" },
  { src: kovalam, label: "Lighthouse Beach, Kovalam", author: "P.K.Niyogi", source: commons + "Kovalam_Lighthouse_Beach.JPG",
    license: "Public domain" },
];

const photos: Record<string, string[]> = {
  munnar: [munnar, munnarLake],
  thekkady: [thekkady],
  alappuzha: [alappuzha],
  alleppey: [alappuzha],
  kovalam: [kovalam],
};

export const routePhoto = (city: string, night: number) => photos[city.trim().toLowerCase()]?.[night];
