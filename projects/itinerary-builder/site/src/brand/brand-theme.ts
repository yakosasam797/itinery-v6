import type { CSSProperties } from "react";
import { isVariantC } from "../proposal/variant.ts";

export interface BrandFont {
  family: string;
  src?: string;
  weight?: number;
  licence?: string;
}

export interface BrandKit {
  agencyName: string;
  logo?: { light?: string; dark?: string; mark?: string };
  colours?: { primary?: string; secondary?: string; accent?: string; unassigned?: string[] };
  fonts?: { display?: BrandFont; body?: BrandFont };
  website?: string;
  helpline?: string;
}

type Hex = `#${string}`;
type RGB = [number, number, number];
type ColourRole = "primary" | "secondary" | "accent";
type Warning = { role: ColourRole; value: Hex; message: string };
type ThemeVars = CSSProperties & Record<`--cx-${string}`, string>;
export interface BrandTheme {
  variables: ThemeVars;
  brandThemeWarnings: Warning[];
}

// Light-theme defaults from @paryatech/ui tokens.
// paryatech-ignore-next-line no-raw-color -- The runtime needs numeric sRGB channels for WCAG and OKLCH calculations.
const defaults = { primary: "#128073", secondary: "#C47A14", accent: "#D0603A" } satisfies Record<ColourRole, Hex>;
// paryatech-ignore-next-line no-raw-color -- WCAG reference white is part of the agency theme calculation.
export const white = "#FFFFFF";
const black = "#000000";
// paryatech-ignore-next-line no-raw-color -- The ink base is defined by the agency theming contract.
const neutral = "#0A0F1A";

export function parseBrandHex(input: unknown): Hex | undefined {
  return typeof input === "string" && /^#[a-f0-9]{6}$/i.test(input) ? input.toUpperCase() as Hex : undefined;
}

function channels(hex: Hex): RGB {
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255) as RGB;
}

function hexColour(rgb: RGB): Hex {
  return `#${rgb.map((value) => Math.round(Math.max(0, Math.min(1, value)) * 255)
    .toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function mix(foreground: Hex, amount: number, background: Hex): Hex {
  const bg = channels(background);
  return hexColour(channels(foreground).map((value, index) => value * amount + bg[index] * (1 - amount)) as RGB);
}

function linear(value: number) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: Hex) {
  const [r, g, b] = channels(hex).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: Hex, background: Hex) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function toLch(hex: Hex) {
  const [r, g, b] = channels(hex).map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, chroma: Math.hypot(a, bb), hue: Math.atan2(bb, a) };
}

function inGamut(lightness: number, chroma: number, hue: number): Hex {
  const asLinearRgb = (c: number): RGB => {
    const a = c * Math.cos(hue);
    const b = c * Math.sin(hue);
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  };
  let rgb = asLinearRgb(chroma);
  if (rgb.some((value) => value < 0 || value > 1)) {
    let low = 0;
    let high = chroma;
    for (let step = 0; step < 16; step++) {
      const mid = (low + high) / 2;
      if (asLinearRgb(mid).every((value) => value >= 0 && value <= 1)) low = mid;
      else high = mid;
    }
    rgb = asLinearRgb(low);
  }
  return hexColour(rgb.map((value) => value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055) as RGB);
}

function adjustContrast(foreground: Hex, backgrounds: Hex[], minimum: number, fallback: Hex) {
  const passes = (candidate: Hex) => backgrounds.every((background) => contrastRatio(candidate, background) >= minimum);
  if (passes(foreground)) return { colour: foreground, removed: 0 };
  const { lightness, chroma, hue } = toLch(foreground);
  for (let step = 1; step <= 40; step++) {
    const removed = Math.min(lightness, step * 0.02);
    const colour = inGamut(lightness - removed, chroma, hue);
    if (passes(colour)) return { colour, removed };
    if (removed >= lightness) break;
  }
  return { colour: passes(fallback) ? fallback : black, removed: lightness };
}

export function ensureContrast(foreground: Hex, background: Hex, minimum: number): Hex {
  return adjustContrast(foreground, [background], minimum, neutral).colour;
}

function assignColours(colours: BrandKit["colours"]) {
  const remaining = (colours?.unassigned ?? []).flatMap((value) => {
    const hex = parseBrandHex(value);
    return hex ? [hex] : [];
  });
  const explicitPrimary = parseBrandHex(colours?.primary);
  const explicitSecondary = parseBrandHex(colours?.secondary);
  const explicitAccent = parseBrandHex(colours?.accent);
  const only = [explicitPrimary, explicitSecondary, explicitAccent, ...remaining].filter(Boolean);
  const primary = only.length === 1 ? only[0]! : explicitPrimary
    ?? remaining.sort((a, b) => contrastRatio(b, white) - contrastRatio(a, white)).shift()
    ?? defaults.primary;
  if (only.length === 1) {
    const { lightness, chroma, hue } = toLch(primary);
    return { primary, secondary: inGamut(lightness, chroma, hue - Math.PI / 9), accent: defaults.accent };
  }
  const warmth = (colour: Hex) => {
    const { chroma, hue } = toLch(colour);
    return chroma * Math.cos(hue - Math.PI / 4);
  };
  const accent = explicitAccent ?? (remaining.length > 1 || explicitSecondary
    ? remaining.sort((a, b) => warmth(b) - warmth(a)).shift() : undefined) ?? defaults.accent;
  return { primary, accent, secondary: explicitSecondary ?? remaining[0] ?? defaults.secondary };
}

export function resolveBrandTheme(kit: BrandKit): BrandTheme {
  const { primary, secondary, accent } = assignColours(kit.colours);
  const page = mix(primary, 0.03, white);
  const tint = mix(secondary, 0.1, white);
  const warm = mix(accent, 0.1, white);
  const backgrounds: Hex[] = [white, page, tint, warm];
  const ink = mix(primary, 0.14, neutral);
  const text = (colour: Hex, minimum = 4.5) => adjustContrast(colour, backgrounds, minimum, ink).colour;
  const fixedAction = adjustContrast(primary, [white], 4.5, ink);
  const useInk = fixedAction.removed > 0.25 && contrastRatio(ink, primary) >= 4.5;
  const action = useInk ? primary : fixedAction.colour;
  const onAction = useInk ? ink : white;
  // V4 · C: a near-black action (Travel Munk) cannot darken on hover, so it lightens instead.
  const hover = isVariantC() && luminance(action) < 0.02 ? mix(action, 0.82, white) : mix(action, 0.85, black);
  const accentText = text(accent);
  const secondaryText = text(secondary);
  const link = text(action);
  const warnings: Warning[] = [];
  if (useInk) warnings.push({ role: "primary", value: action, message: "Your primary colour uses dark button text for readability." });
  else if (action !== primary) warnings.push({ role: "primary", value: action, message: `We use a darker primary shade (${action}) for readable buttons.` });
  if (link !== action) warnings.push({ role: "primary", value: link, message: `We use a darker primary shade (${link}) for links.` });
  if (secondaryText !== secondary) warnings.push({ role: "secondary", value: secondaryText, message: `We use a darker secondary shade (${secondaryText}) for small text.` });
  if (accentText !== accent) warnings.push({ role: "accent", value: accentText, message: `We use a darker accent shade (${accentText}) for small text.` });
  const body = [fontFamily(kit.fonts?.body), "var(--pt-font-sans)", '"Noto Sans"'].filter(Boolean).join(", ");
  const display = [fontFamily(kit.fonts?.display), body].filter(Boolean).join(", ");
  return {
    brandThemeWarnings: warnings,
    variables: {
      "--cx-page": page, "--cx-surface": white, "--cx-surface-tint": tint, "--cx-surface-warm": warm,
      "--cx-ink": ink, "--cx-muted": text(mix(ink, 0.68, white), 4.65), "--cx-rule": adjustContrast(mix(primary, 0.14, white), [page, white], 1.2, ink).colour,
      "--cx-rule-strong": text(mix(ink, 0.4, white), 3),
      "--cx-action": action, "--cx-on-action": onAction,
      "--cx-action-hover": contrastRatio(hover, onAction) >= 4.5 ? hover : action,
      "--cx-link": link, "--cx-accent": accent, "--cx-accent-text": accentText,
      "--cx-secondary": secondary, "--cx-secondary-text": secondaryText, "--cx-day-marker": accentText,
      "--cx-price-bg": tint, "--cx-price-ink": ink,
      "--cx-focus": text(action, 3),
      // paryatech-ignore-next-line no-raw-color -- The scrim uses the resolved ink role from agency data.
      "--cx-scrim": `linear-gradient(transparent, rgb(from ${ink} r g b / .84))`,
      "--cx-font-display": display, "--cx-font-body": body,
      "--cx-display-weight": String(kit.fonts?.display?.weight ?? (kit.fonts?.display ? 600 : 700)),
      "--cx-display-word-spacing": kit.fonts?.display?.family === "Clash Display" ? ".08em" : "normal",
    },
  };
}

function fontFamily(font?: BrandFont) {
  if (!font || font.family === "Public Sans") return undefined;
  return JSON.stringify(font.src ? `Brand upload ${font.family}` : font.family);
}

export function brandFontRules(kit: BrandKit) {
  const uploads = [kit.fonts?.display, kit.fonts?.body].filter((font): font is BrandFont & { src: string } =>
    Boolean(font?.src && fontDataUrl.test(font.src)));
  return uploads.map((font) => `@font-face{font-family:${fontFamily(font)};src:url(${JSON.stringify(font.src)});font-display:swap;font-weight:${font.weight ?? 400};}`).join("\n");
}

export const fontDataUrl = /^data:(?:font\/(?:woff2|otf)|application\/(?:octet-stream|font-woff2|x-font-opentype|vnd\.ms-opentype))?;base64,[a-z0-9+/=]+$/i;
