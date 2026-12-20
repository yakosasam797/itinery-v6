import type { PlannerDay } from "../../direction-model";
import { regionByName } from "../../v4l/regions";
import { routePhoto } from "../photos";

type DayCopy = { location: string; title: string; description: string; image: string };
type CopyField = Exclude<keyof DayCopy, "location">;
const copyFields: CopyField[] = ["title", "description", "image"];

const routeDestinations = {
  thekkady: { title: "Periyar Lake and spice plantations", description: "Explore the Periyar Lake area and leave time for a guided spice plantation walk." },
  kovalam: { title: "Along the coast in Kovalam", description: "Spend time on the shore around Lighthouse Beach." },
};

// Other entries in the region catalogue use demo stand-ins. A day suggested for a city should show that city.
const verifiedRegionPhotos = new Set(["Jaipur", "Jodhpur", "Udaipur", "Pushkar", "Ubud", "Seminyak", "Uluwatu", "Manali", "Shimla"]);

export function suggestedDayCopy(location: string): DayCopy {
  const city = location.split("→").at(-1)?.split(",")[0].trim() ?? "";
  const key = city.toLowerCase();
  const region = regionByName(key === "alappuzha" ? "Alleppey" : city);
  const routeCopy = key === "thekkady" || key === "kovalam" ? routeDestinations[key] : undefined;
  return {
    location,
    title: region?.title ?? routeCopy?.title ?? "",
    description: region?.intro ?? routeCopy?.description ?? "",
    image: routePhoto(city, 0) ?? (region && verifiedRegionPhotos.has(region.name) ? region.image : ""),
  };
}

export function dayCopyOverrides(day: PlannerDay): CopyField[] {
  return Array.isArray(day.locationCopyOverrides)
    ? copyFields.filter((field) => day.locationCopyOverrides?.includes(field))
    : copyFields.filter((field) => Boolean(day[field]?.trim()));
}

export function applyDayCopy(previous: DayCopy, location: string, overrides: readonly CopyField[]): DayCopy {
  const next = suggestedDayCopy(location);
  for (const field of overrides) next[field] = previous[field];
  return next;
}
