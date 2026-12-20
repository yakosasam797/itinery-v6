import { afterEach, describe, expect, it } from "vitest";
import { assertCustomerSafe } from "../site/pdf/contract.js";
import { customerPreviewLayouts } from "../site/src/proposal/customer-preview-layouts";
import { standaloneDocument, standaloneMediaRefs, standaloneSearch } from "../site/src/proposal/standalone/standalone-document";
import { blankImage, rewriteAssetUrls, standaloneCss } from "../site/src/proposal/standalone/standalone-urls";

// Standalone customer page (scripts/build-standalone.mjs): one self-contained HTML file per template.
afterEach(() => window.history.replaceState(null, "", "/"));
const media = { "proposal-media/a.jpg": "data:image/jpeg;base64,AAA", "proposal-media/a-640.webp": "data:image/webp;base64,BBB" };

describe("standalone asset URLs", () => {
  it("swaps sentinel URLs, also in srcset, styles and resolved file: URLs", () => {
    expect(rewriteAssetUrls("/__standalone__/proposal-media/a.jpg", media)).toBe(media["proposal-media/a.jpg"]);
    expect(rewriteAssetUrls("/__standalone__/proposal-media/a-640.webp 640w, /__standalone__/proposal-media/a.jpg 960w", media))
      .toBe(`${media["proposal-media/a-640.webp"]} 640w, ${media["proposal-media/a.jpg"]} 960w`);
    expect(rewriteAssetUrls('url("file:///D:/__standalone__/proposal-media/a.jpg")', media)).toBe(`url("${media["proposal-media/a.jpg"]}")`);
    expect(rewriteAssetUrls("https://example.com/photo.jpg", media)).toBe("https://example.com/photo.jpg");
  });

  it("reports a file the build did not bundle and shows a blank image instead of requesting it", () => {
    const missing: string[] = [];
    expect(rewriteAssetUrls("/__standalone__/proposal-media/b.jpg", media, (path) => missing.push(path))).toBe(blankImage);
    expect(missing).toEqual(["proposal-media/b.jpg"]);
  });

  it("lets src attribute selectors match the kept public path", () => {
    expect(standaloneCss('.cx-logo img[src$="brand/travel-munk-lockup.png"]{block-size:1px}'))
      .toBe('.cx-logo img:is([src$="brand/travel-munk-lockup.png"],[data-standalone-src$="brand/travel-munk-lockup.png"]){block-size:1px}');
  });
});

describe("standalone document", () => {
  it("is the V4 · F example in the Travel Munk kit, without staff-only keys, for every template", () => {
    for (const { value: layout } of customerPreviewLayouts) {
      window.history.replaceState(null, "", standaloneSearch(layout));
      const document = standaloneDocument(layout);
      expect(document.brandKit?.agencyName).toBe("Travel Munk");
      expect(document.tiers?.length).toBeGreaterThan(1);
      expect(document.families?.length).toBeGreaterThan(1);
      expect(() => assertCustomerSafe(document)).not.toThrow();
      const { refs } = standaloneMediaRefs(layout);
      expect(refs).toContain("brand/travel-munk-lockup.png");
      expect(refs.some((path) => path.startsWith("proposal-media/stays/"))).toBe(true);
    }
  });

  it("keeps the chosen option and family on reload", () => {
    expect(standaloneSearch("journey-bali", "?tier=premium&family=f2&staff=1"))
      .toBe("?version=r&customerPreview=1&examplePreview=journey-bali&brand=travel-munk&tier=premium&family=f2");
  });
});
