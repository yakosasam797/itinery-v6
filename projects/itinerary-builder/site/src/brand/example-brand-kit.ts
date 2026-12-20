import type { BrandKit } from "./brand-theme";
import { isVariantC } from "../proposal/variant.ts";

export const brandAsset = (path: string) => `${import.meta.env?.BASE_URL ?? "/"}${path}`;

export const exampleBrandKit: BrandKit = {
  agencyName: "Fly humare saath",
  logo: { light: brandAsset("brand/fly-humare-saath-lockup.png") },
  website: "https://flyhumaresaath.in",
  helpline: "+91 98200 14210",
  // paryatech-ignore-next-line no-raw-color -- These three hex values are the sample agency's brand inputs.
  colours: { primary: "#0130C1", secondary: "#239DFD", accent: "#F86912" },
  fonts: {
    display: { family: "Clash Display", licence: "ITF Free Font License 2.0" },
    body: { family: "Satoshi" },
  },
};

/**
 * V4 · C demo: a second sample agency. Colours are sampled from its logo only:
 * the logo's near-black for buttons (white text), a dark grey mixed from that black
 * (80% black, 20% white) as secondary, and the logo yellow as accent. Fonts stay the same.
 * Website and helpline are demo values.
 */
export const travelMunkBrandKit: BrandKit = {
  agencyName: "Travel Munk",
  logo: { light: brandAsset("brand/travel-munk-lockup.png") },
  website: "https://travelmunk.in",
  helpline: "+91 98200 31460",
  // paryatech-ignore-next-line no-raw-color -- These three hex values are the second sample agency's brand inputs, sampled from its logo.
  colours: { primary: "#1B1B1B", secondary: "#494949", accent: "#FEC302" },
  fonts: exampleBrandKit.fonts,
};

export type ExampleBrandId = "fly-humare-saath" | "travel-munk";

export const exampleBrands: Record<ExampleBrandId, { label: string; kit: BrandKit }> = {
  "fly-humare-saath": { label: "Fly humare saath", kit: exampleBrandKit },
  "travel-munk": { label: "Travel Munk", kit: travelMunkBrandKit },
};

export const exampleBrandOptions = (Object.keys(exampleBrands) as ExampleBrandId[])
  .map((value) => ({ value, label: exampleBrands[value].label }));

export function exampleBrandId(value: unknown): ExampleBrandId | undefined {
  return value === "fly-humare-saath" || value === "travel-munk" ? value : undefined;
}

/** The bare host of an agency website ("travelmunk.in"), for demo addresses on that agency's domain. */
export function brandHost(kit: BrandKit) {
  try { return kit.website ? new URL(kit.website).hostname.replace(/^www\./, "") : undefined; }
  catch { return undefined; }
}

/**
 * V4 · C demo: the sample planners' work emails are on the Fly humare saath domain. When the
 * templates are shown in another sample agency, show the same planner on that agency's domain.
 */
export function withBrandEmailDomain<T extends { email?: string }>(contact: T | undefined, kit: BrandKit): T | undefined {
  const host = isVariantC() ? brandHost(kit) : undefined;
  if (!host || !contact?.email?.endsWith("@flyhumaresaath.in")) return contact;
  return { ...contact, email: contact.email.replace(/@flyhumaresaath\.in$/, `@${host}`) };
}
