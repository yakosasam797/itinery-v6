import { vehicleMediaUrl } from "../../vehicle-media";

export function vehiclePhoto(name: string, includeCatalogue = false, base?: string) {
  const model = name.trim().toLowerCase();
  if (/\binnova\b|^mpv$/.test(model)) return vehicleMediaUrl("mpv", base);
  if (model === "sedan") return vehicleMediaUrl("sedan", base);
  if (["suv", "premium suv"].includes(model)) return vehicleMediaUrl("suv", base);
  if (!includeCatalogue) return undefined;
  if (/\bsedan\b/.test(model)) return vehicleMediaUrl("sedan", base);
  if (/\b(tempo|force) traveller\b/.test(model)) return vehicleMediaUrl("tempo", base);
  if (model === "coach") return vehicleMediaUrl("coach", base);
  return undefined;
}
