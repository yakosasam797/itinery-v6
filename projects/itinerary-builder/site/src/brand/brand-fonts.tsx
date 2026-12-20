import { brandFontRules, type BrandKit } from "./brand-theme";
import { brandAsset } from "./example-brand-kit";
import publicSans from "@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2?url";
import { isVariantJ } from "../proposal/variant";
import "./brand-logo.css";

const satoshiFonts = [["Regular", 400], ["Medium", 500], ["Bold", 700]] as const;
const clashFonts = [["Medium", 500], ["Semibold", 600]] as const;
const localRules = [
  ...satoshiFonts.map(([file, weight]) => face("Satoshi", `Satoshi-${file}`, weight)),
  ...clashFonts.map(([file, weight]) => face("Clash Display", `ClashDisplay-${file}`, weight)),
].join("\n");

/**
 * V4 · J: Satoshi and Clash Display draw the en dash as wide as an em dash, so "12–17 May" read as "12—17 May".
 * Public Sans draws that one character for them (declared after the brand faces, so it wins for U+2013 only).
 */
const enDashRules = [...satoshiFonts.map(([, weight]) => ["Satoshi", weight] as const), ...clashFonts.map(([, weight]) => ["Clash Display", weight] as const)]
  .map(([name, weight]) => `@font-face{font-family:"${name}";src:url("${publicSans}") format("woff2");font-weight:${weight};unicode-range:U+2013;font-display:swap;}`)
  .join("\n");

function face(name: string, file: string, weight: number) {
  return `@font-face{font-family:"${name}";src:url("${brandAsset(`fonts/${file}.woff2`)}") format("woff2");font-weight:${weight};font-display:swap;}`;
}

export function BrandFonts({ kit, preloadWeight }: { kit: BrandKit; preloadWeight?: 500 | 600 }) {
  const extraRules = brandFontRules(kit);
  const localAvailable = import.meta.env?.VITE_LOCAL_CUSTOMER_FONTS === true;
  return <>
    {localAvailable && preloadWeight && kit.fonts?.display?.family === "Clash Display" && !kit.fonts.display.src &&
      <link rel="preload" href={brandAsset(`fonts/ClashDisplay-${preloadWeight === 500 ? "Medium" : "Semibold"}.woff2`)} as="font" type="font/woff2" crossOrigin="anonymous" />}
    {localAvailable && preloadWeight && kit.fonts?.body?.family === "Satoshi" && !kit.fonts.body.src &&
      <link rel="preload" href={brandAsset("fonts/Satoshi-Regular.woff2")} as="font" type="font/woff2" crossOrigin="anonymous" />}
    {localAvailable && <style precedence="brand" href="customer-brand-fonts">{localRules}</style>}
    {extraRules && <style>{extraRules}</style>}
    {isVariantJ() && <style>{enDashRules}</style>}
  </>;
}
