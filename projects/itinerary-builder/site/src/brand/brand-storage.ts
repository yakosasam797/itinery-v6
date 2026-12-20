import { useSyncExternalStore } from "react";
import { fontDataUrl, parseBrandHex, type BrandFont, type BrandKit } from "./brand-theme";
import { exampleBrandId, exampleBrandKit, exampleBrands, type ExampleBrandId } from "./example-brand-kit";
import { isVariantC } from "../proposal/variant.ts";

export const brandStorageKey = "parya.brandkit.v1";
const changeEvent = "parya-brandkit-change";
const safeFamily = /^[\p{L}\p{N} _.-]{1,80}$/u;
const logoDataUrl = /^data:image\/(?:png|jpe?g|webp|avif);base64,[a-z0-9+/=]+$/i;
const maxDataLength = 1_500_000;
const defaultLogo = exampleBrandKit.logo?.light;
const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
const shortText = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

function validLogo(value: unknown) {
  if (typeof value === "string" && /^\/(?!\/)[\w./-]*brand\/fly-humare-saath\.png$/.test(value)) return defaultLogo;
  return typeof value === "string" && value.length <= maxDataLength &&
    (value === defaultLogo || /^\/(?!\/)[\w./-]*brand\/(?:fly-humare-saath|travel-munk)-lockup\.png$/.test(value) || logoDataUrl.test(value)) ? value : undefined;
}

function validFont(value: unknown): BrandFont | undefined {
  const font = record(value);
  const family = shortText(font.family, 80);
  if (!safeFamily.test(family)) return undefined;
  const src = typeof font.src === "string" && font.src.length <= maxDataLength && fontDataUrl.test(font.src) ? font.src : undefined;
  if (font.src && !src) return undefined;
  return {
    family, src,
    weight: typeof font.weight === "number" && Number.isInteger(font.weight) && font.weight >= 100 && font.weight <= 900 ? font.weight : undefined,
    licence: shortText(font.licence, 160) || undefined,
  };
}

export function validateBrandKit(value: unknown): BrandKit {
  const source = record(value);
  const logo = record(source.logo);
  const colours = record(source.colours);
  const fonts = record(source.fonts);
  const website = shortText(source.website, 254);
  const helpline = shortText(source.helpline, 32);
  return {
    agencyName: shortText(source.agencyName, 100) || "Your travel agency",
    logo: { light: validLogo(logo.light), dark: validLogo(logo.dark), mark: validLogo(logo.mark) },
    colours: {
      primary: parseBrandHex(colours.primary), secondary: parseBrandHex(colours.secondary), accent: parseBrandHex(colours.accent),
      unassigned: Array.isArray(colours.unassigned) ? colours.unassigned.slice(0, 3).flatMap((entry) => parseBrandHex(entry) ?? []) : undefined,
    },
    fonts: { display: validFont(fonts.display), body: validFont(fonts.body) },
    website: /^https?:\/\/[^\s]+$/i.test(website) ? website : undefined,
    helpline: /^\+?[\d ()-]{7,32}$/.test(helpline) && /^\d{7,15}$/.test(helpline.replace(/\D/g, "")) ? helpline : undefined,
  };
}

// V4 · C only: the staff can switch between the two sample agencies. Every other
// version keeps reading the single saved kit under `brandStorageKey`.
const brandChoiceKey = "parya.v4c.brand";
const defaultBrand: ExampleBrandId = "fly-humare-saath";
const storageKeyFor = (brand: ExampleBrandId) => brand === defaultBrand ? brandStorageKey : `parya.brandkit.${brand}.v1`;

function stored(key: string) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

/** The sample agency shown on V4 · C: `?brand=` first, then this browser's last choice. Always Fly humare saath elsewhere. */
export function activeExampleBrand(params = new URLSearchParams(globalThis.location?.search)): ExampleBrandId {
  if (!isVariantC(params)) return defaultBrand;
  return exampleBrandId(params.get("brand")) ?? exampleBrandId(stored(brandChoiceKey)) ?? defaultBrand;
}

export function setActiveExampleBrand(brand: ExampleBrandId) {
  try { localStorage.setItem(brandChoiceKey, brand); }
  catch { /* The URL below still carries the choice. */ }
  const url = new URL(location.href);
  url.searchParams.set("brand", brand);
  history.replaceState(history.state, "", url);
  window.dispatchEvent(new Event(changeEvent));
}

function parseKit(brand: ExampleBrandId, raw: string | null): BrandKit {
  const fallback = exampleBrands[brand].kit;
  if (raw === null) return fallback;
  try { return validateBrandKit(JSON.parse(raw)); }
  catch { return fallback; }
}

export function readBrandKit(raw?: string | null): BrandKit {
  if (raw !== undefined) return parseKit(defaultBrand, raw);
  const brand = activeExampleBrand();
  return parseKit(brand, stored(storageKeyFor(brand)));
}

function snapshot() {
  const brand = activeExampleBrand();
  return `${brand}|${stored(storageKeyFor(brand)) ?? ""}`;
}

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("popstate", update);
  window.addEventListener(changeEvent, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("popstate", update);
    window.removeEventListener(changeEvent, update);
  };
}

export function useBrandKit() {
  const value = useSyncExternalStore(subscribe, snapshot, () => `${defaultBrand}|`);
  const split = value.indexOf("|");
  const brand = exampleBrandId(value.slice(0, split)) ?? defaultBrand;
  return parseKit(brand, value.slice(split + 1) || null);
}

export function useActiveExampleBrand() {
  return useSyncExternalStore(subscribe, () => activeExampleBrand(), () => defaultBrand);
}

export function saveBrandKit(kit: BrandKit, brand = activeExampleBrand()) {
  localStorage.setItem(storageKeyFor(brand), JSON.stringify(validateBrandKit(kit)));
  window.dispatchEvent(new Event(changeEvent));
}
