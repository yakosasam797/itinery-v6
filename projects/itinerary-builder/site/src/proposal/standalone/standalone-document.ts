import { exampleBrands, type ExampleBrandId } from "../../brand/example-brand-kit";
import { withExampleOptions } from "../customer/example-options";
import type { CustomerPreviewLayout } from "../customer-preview-layouts";
import { baliExampleStops, baliSampleStops, customerTemplateExamples, guideExampleCoverAlternates, heritageExampleStops, rajasthanExampleStops } from "../example-journey-atlas";
import type { CustomerProposalDocument } from "../v4b/contracts";
import { withoutStaffFields } from "../../../pdf/contract.js";

// The standalone customer page (scripts/build-standalone.mjs) is always V4 · F, for one template example and brand.
export const standaloneVersion = "r";
export const standaloneBrand: ExampleBrandId = "travel-munk";

/** The URL query the customer page reads its version, template and brand from (selection keys are kept). */
export function standaloneSearch(layout: CustomerPreviewLayout, current = "") {
  const params = new URLSearchParams({ version: standaloneVersion, customerPreview: "1", examplePreview: layout, brand: standaloneBrand });
  const previous = new URLSearchParams(current);
  for (const key of ["tier", "family"]) {
    const value = previous.get(key);
    if (value) params.set(key, value);
  }
  return `?${params}`;
}

/** The template example exactly as V4 · F shows it (options, rooms, families, payments), in the bundled brand kit,
 *  without staff-only keys (cost, internal notes...), as the PDF request strips them. Call after the URL is set. */
export function standaloneDocument(layout: CustomerPreviewLayout, brand: ExampleBrandId = standaloneBrand): CustomerProposalDocument {
  const document = withoutStaffFields(withExampleOptions(customerTemplateExamples[layout])) as CustomerProposalDocument;
  return { ...document, brandKit: exampleBrands[brand].kit };
}

/** Every public file path (`proposal-media/...`, `brand/...`) the template's document and its cover stops refer to. */
export function standaloneMediaRefs(layout: CustomerPreviewLayout) {
  const document = standaloneDocument(layout);
  const bali = layout === "trip-guide" || layout === "journey-bali";
  const stops = bali ? [guideExampleCoverAlternates, baliExampleStops, baliSampleStops] : [heritageExampleStops, rajasthanExampleStops];
  const refs = new Set<string>();
  const seen = new WeakSet<object>();
  const visit = (value: unknown) => {
    if (typeof value === "string") {
      for (const [path] of value.matchAll(/(?:proposal-media|brand|fonts)\/[\w./-]+?\.(?:jpe?g|png|webp|avif|svg|gif|woff2)/g)) refs.add(path);
    } else if (value && typeof value === "object" && !seen.has(value)) {
      seen.add(value);
      for (const child of value instanceof Map ? value.values() : Object.values(value)) visit(child);
    }
  };
  visit(document);
  stops.forEach(visit);
  return { title: document.title, agency: document.brandKit?.agencyName ?? "", refs: [...refs].sort() };
}
