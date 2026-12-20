import type { Service } from "../model";
import { vehiclePhoto } from "../route-first/journey/vehicle-photo";
import { transportModeOf } from "../route-first/transport-mode";
import type { CustomerMove } from "../v4b/contracts";
import { publicMediaUrl } from "./customer-data";

const cataloguePhoto = (model: string) => publicMediaUrl(vehiclePhoto(model.replace(/^\d+\s*[×x]\s*/i, ""), true));
const nonNegative = (value: number) => Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
const genericPhoto = /\/sample-transfer\.jpg(?:[?#]|$)/i;
const stockVehiclePhoto = /\/proposal-media\/transport\/(?:sedan|mpv|suv|tempo-traveller|coach)\.jpg(?:[?#]|$)/i;
const isRoad = (mode: CustomerMove["mode"]) => mode !== "train" && mode !== "boat";
type MediaSource = Pick<Service, "type" | "transportMode" | "transportRoute" | "vehicle" | "image" | "photo">;

function savedPhoto(value: unknown, catalogue?: string) {
  const src = publicMediaUrl(value);
  // Catalogue art from the previous vehicle can still be saved on older proposals.
  return src && !genericPhoto.test(src) && !(catalogue && stockVehiclePhoto.test(src)) ? src : undefined;
}

export function customerTransportMedia(service: MediaSource, safe: (value: string) => string = (value) => value) {
  const mode = transportModeOf(service);
  const route = service.transportRoute?.trim();
  const { vehicle } = service;
  const name = vehicle ? safe(vehicle.type).trim().slice(0, 140) : "";
  const fleetPhotos = isRoad(mode) && vehicle?.fleet?.length
    ? [...new Map(vehicle.fleet.flatMap((group) => {
      const name = safe(group.name).trim().slice(0, 80);
      const src = cataloguePhoto(name);
      return src ? [[src, { name, src }] as const] : [];
    })).values()]
    : [];
  const catalogue = fleetPhotos[0]?.src ?? (isRoad(mode) ? cataloguePhoto(name) : undefined);
  const saved = savedPhoto(service.photo, catalogue) ?? savedPhoto(service.image, catalogue);
  const photo = saved ?? catalogue;
  return {
    mode,
    ...(route && { route: safe(route) }),
    ...(photo && { photo }),
    ...(name && vehicle && { vehicle: { type: name, seats: nonNegative(vehicle.seats), bags: nonNegative(vehicle.bags), ...(vehicle.ac && { ac: true }) } }),
    ...(!saved && fleetPhotos.length > 1 && { fleetPhotos }),
  };
}

/** Already shared versions have a vehicle label in detail even when no media was projected. */
export function customerMovePhoto(move: CustomerMove, catalogue = false) {
  if (!catalogue || move.type === "Flight" || !isRoad(move.mode)) return publicMediaUrl(move.photo);
  const fallback = cataloguePhoto(move.vehicle?.type ?? move.detail.split(/,| · /)[0]);
  return savedPhoto(move.photo, fallback) ?? fallback;
}
