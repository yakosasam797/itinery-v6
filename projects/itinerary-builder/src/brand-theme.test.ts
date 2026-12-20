import { describe, expect, it } from "vitest";
import { contrastRatio, resolveBrandTheme, type BrandKit } from "../site/src/brand/brand-theme";
import { validateBrandKit } from "../site/src/brand/brand-storage";
import { exampleBrandKit } from "../site/src/brand/example-brand-kit";

const kits: [string, BrandKit][] = [
  ["Fly humare saath", exampleBrandKit],
  ["one light colour", { agencyName: "Sunshine", colours: { primary: "#FFD400" } }],
  ["empty kit", { agencyName: "Atlas" }],
  ["three similar blues", { agencyName: "Harbour", colours: { unassigned: ["#0033BF", "#0D37C0", "#0A39C7"] } }],
];

describe.each(kits)("%s", (_name, kit) => {
  it("meets the customer contrast gates", () => {
    const { variables } = resolveBrandTheme(kit);
    const colour = (role: string) => variables[`--cx-${role}`] as `#${string}`;
    const ratio = (foreground: string, background: string) => contrastRatio(colour(foreground), colour(background));
    for (const background of ["page", "surface", "surface-tint", "surface-warm"]) {
      expect(ratio("ink", background)).toBeGreaterThanOrEqual(7);
      for (const role of ["muted", "link", "accent-text", "secondary-text"]) {
        expect(ratio(role, background)).toBeGreaterThanOrEqual(4.5);
      }
      expect(ratio("focus", background)).toBeGreaterThanOrEqual(3);
      expect(ratio("rule-strong", background)).toBeGreaterThanOrEqual(3);
    }
    expect(ratio("rule", "page")).toBeGreaterThanOrEqual(1.2);
    expect(ratio("on-action", "action")).toBeGreaterThanOrEqual(4.5);
    expect(ratio("on-action", "action-hover")).toBeGreaterThanOrEqual(4.5);
    expect(ratio("price-ink", "price-bg")).toBeGreaterThanOrEqual(4.5);
  });
});

it("keeps the Fly humare saath action and decorative colours", () => {
  const { variables, brandThemeWarnings } = resolveBrandTheme(exampleBrandKit);
  expect(variables["--cx-action"]).toBe("#0130C1");
  expect(variables["--cx-accent"]).toBe("#F86912");
  expect(variables["--cx-secondary"]).toBe("#239DFD");
  expect(brandThemeWarnings.map(({ role }) => role)).toContain("accent");
});

it("validates stored branding fields before using them", () => {
  expect(validateBrandKit({ logo: { dark: "javascript:void(0)" }, website: "javascript:void(0)",
    colours: { primary: "#FFD400", accent: "navy" }, fonts: { body: { family: "Unsafe", src: "https://example.com/font" } },
  })).toMatchObject({
    agencyName: "Your travel agency", logo: { dark: undefined }, website: undefined,
    colours: { primary: "#FFD400", accent: undefined }, fonts: { body: undefined },
  });
});
