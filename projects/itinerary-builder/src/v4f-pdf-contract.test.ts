import { afterEach, describe, expect, it } from "vitest";
import { seedSupply } from "../site/src/supply";
import { customerDocument, quoteFor } from "../site/src/proposal/l-model";
import { activateV4Rates, reconcileV4Rates } from "../site/src/proposal/v4-rate-quotes";
import { edgeCasesProposal, proposalSupply } from "../site/src/proposal/v4e/edge-cases";
import { withExampleOptions } from "../site/src/proposal/customer/example-options";
import { customerTemplateExamples } from "../site/src/proposal/example-journey-atlas";
import { exampleBrands } from "../site/src/brand/example-brand-kit";
import { customerPdfPayload } from "../site/src/proposal/customer-pdf-download";
import { assertCustomerSafe, contentDisposition, pdfFileName, validatePdfRequest, withoutStaffFields, allowPdfResource } from "../site/pdf/contract.js";
// @ts-expect-error The Worker is plain JavaScript without type declarations.
import { handlePdf } from "../../../worker/pdf.js";

// V4 · F customer PDF: what leaves the planner's browser, and how both renderers check it.
const at = (version: string) => window.history.replaceState(null, "", "?version=" + version);
afterEach(() => window.history.replaceState(null, "", "/"));
const forbidden = /\b(?:cost|costs|costing|supplier|vendor|markup|margin|internalNote|rate[- ]card)\b|Valley Family Hospitality|Bali Private Transport|Bali Family Stays|Ubud Nature Hospitality|PRIVATE_OPERATION_NOTE/i;
const layouts = Object.keys(customerTemplateExamples) as (keyof typeof customerTemplateExamples)[];

function edgeCasesDocument() {
  const supply = proposalSupply(seedSupply(), true);
  const record = edgeCasesProposal(supply);
  const proposal = activateV4Rates(reconcileV4Rates(record, supply, record.updated), supply);
  return { document: customerDocument(proposal, "trip-guide"), complete: quoteFor(proposal).complete };
}

describe("V4 · F PDF request", () => {
  it("the Edge cases customer document is customer-safe as it is", () => {
    at("r");
    const { document } = edgeCasesDocument();
    expect(() => assertCustomerSafe(document)).not.toThrow();
    const payload = customerPdfPayload({ document, layout: "trip-guide", brand: exampleBrands["travel-munk"].kit, complete: true, optionId: document.tiers?.[0]?.id }, "Edge-cases");
    expect(JSON.stringify(payload)).not.toMatch(forbidden);
    const { input, fileName } = validatePdfRequest(JSON.parse(JSON.stringify(payload)));
    expect(fileName).toBe("Edge-cases");
    expect(input.optionId).toBe(document.tiers?.[0]?.id);
    expect(input.document).toEqual(JSON.parse(JSON.stringify(withoutStaffFields(document))));
  });

  for (const layout of layouts) it(`${layout}: the example's staff-only fields are stripped before sending`, () => {
    at("r");
    const document = withExampleOptions(customerTemplateExamples[layout]);
    expect(() => assertCustomerSafe(document)).toThrow(/Staff-only field/);
    const payload = customerPdfPayload({ document, layout, brand: exampleBrands["fly-humare-saath"].kit, complete: true }, "Example");
    expect(JSON.stringify(payload)).not.toMatch(forbidden);
    expect(() => validatePdfRequest(JSON.parse(JSON.stringify(payload)))).not.toThrow();
  });

  it("refuses staff records, unknown templates and bad ids", () => {
    const document = { title: "Trip", days: [{ services: [{ title: "Hotel", margin: 12 }] }] };
    expect(() => validatePdfRequest({ document, layout: "trip-guide" })).toThrow(/days\[0\]\.services\[0\]\.margin/);
    expect(() => validatePdfRequest({ document: { title: "Trip", days: [] }, layout: "poster" })).toThrow(/layout/);
    expect(() => validatePdfRequest({ document: { title: "Trip", days: [] }, layout: "trip-guide", optionId: "<script>" })).toThrow(/optionId/);
    expect(() => validatePdfRequest({ document: { days: [] }, layout: "trip-guide" })).toThrow(/title/);
  });

  it("names the file from the trip and option", () => {
    expect(pdfFileName("Bali Family Holiday · Comfort")).toBe("Bali-Family-Holiday-Comfort");
    expect(pdfFileName("")).toBe("Travel-itinerary");
    expect(contentDisposition("Bali-Family-Holiday-Comfort")).toBe(`attachment; filename="Bali-Family-Holiday-Comfort.pdf"; filename*=UTF-8''Bali-Family-Holiday-Comfort.pdf`);
  });

  it("lets the headless page reach only its own origin and public https hosts", () => {
    const origin = "https://studio.example";
    expect(allowPdfResource("https://studio.example/itinerary/x.css", origin)).toBe(true);
    expect(allowPdfResource("https://images.unsplash.com/photo.jpg", origin)).toBe(true);
    expect(allowPdfResource("data:image/png;base64,AAAA", origin)).toBe(true);
    for (const url of ["http://169.254.169.254/latest", "https://localhost/x", "https://10.0.0.4/", "http://images.example/a.jpg", "file:///etc/passwd"])
      expect(allowPdfResource(url, origin)).toBe(false);
  });
});

describe("V4 · F PDF Worker route", () => {
  const request = (body: string, headers: Record<string, string> = {}) => new Request("https://studio.example/itinerary/api/pdf",
    { method: "POST", headers: { "content-type": "application/json", ...headers }, body });

  it("answers 501 pdf-unavailable until the Browser Rendering binding exists", async () => {
    const response = await handlePdf(request("{}"), {});
    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({ error: "pdf-unavailable" });
  });

  it("checks the request before starting a browser", async () => {
    const env = { BROWSER: {} };
    expect((await handlePdf(request("{}"), env)).status).toBe(400);
    expect((await handlePdf(request("{}", { origin: "https://elsewhere.example" }), env)).status).toBe(403);
    expect((await handlePdf(request("{}", { "content-type": "text/plain" }), env)).status).toBe(415);
    expect((await handlePdf(request("x".repeat(9 * 1024 * 1024)), env)).status).toBe(413);
    expect((await handlePdf(new Request("https://studio.example/itinerary/api/pdf"), env)).status).toBe(405);
  });
});
