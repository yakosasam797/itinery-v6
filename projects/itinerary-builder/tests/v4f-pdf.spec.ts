import { expect, test, type Page } from "@playwright/test";
import { readPdf } from "./helpers/pdf-text";

// V4 · F: "Save as PDF" asks the PDF service (POST <base>api/pdf) for a server-rendered file. These run against the
// local renderer in the itinerary dev server (site/pdf/dev-renderer.ts); the Worker shares its contract.
const base = process.env.PARYA_TEST_LAB === "1" ? "/itinerary" : "";
const studio = `${base}/proposal.html?version=r`;
// "Shared costs like rooms and cars are split equally" is approved customer copy (V4 · E family prices); every other
// cost, margin or supplier word is staff-only.
const staffOnly = /costing|cost(?!s?likeroomsandcars)|margin|markup|supplier|vendor|internalnote|ratecard|PRIVATE_OPERATION_NOTE|ValleyFamilyHospitality|BaliPrivateTransport|BaliFamilyStays|UbudNatureHospitality|BaliCultureHosts|BaliFamilyActivities|BaliAirQuoteDesk/i;
const compact = (value: string) => value.replace(/\s+/g, "");

type Payload = { document: { title: string }; layout: string; brand: unknown; optionId?: string; complete: boolean; fileName: string };

async function examplePayload(page: Page, layout: string, brand: string): Promise<Payload> {
  await page.goto(`${studio}&customerPreview=1&examplePreview=${layout}`);
  return page.evaluate(async ({ base, layout, brand }) => {
    const { customerTemplateExamples } = await import(`${base}/src/proposal/example-journey-atlas.ts`);
    const { withExampleOptions } = await import(`${base}/src/proposal/customer/example-options.ts`);
    const { exampleBrands } = await import(`${base}/src/brand/example-brand-kit.ts`);
    const { customerPdfPayload } = await import(`${base}/src/proposal/customer-pdf-download.ts`);
    const document = withExampleOptions(customerTemplateExamples[layout]);
    return customerPdfPayload({ document, layout, brand: exampleBrands[brand].kit, complete: true, optionId: document.tiers?.[0]?.id },
      `${document.title} ${brand}`);
  }, { base, layout, brand });
}

async function edgeCasesPayload(page: Page): Promise<Payload & { id: string }> {
  await page.goto(`${studio}&section=Overview`);
  return page.evaluate(async (base) => {
    const { customerDocument, quoteFor } = await import(`${base}/src/proposal/l-model.ts`);
    const { seedSupply } = await import(`${base}/src/supply/index.ts`);
    const { activateV4Rates, reconcileV4Rates } = await import(`${base}/src/proposal/v4-rate-quotes.ts`);
    const { edgeCasesProposal, proposalSupply } = await import(`${base}/src/proposal/v4e/edge-cases.ts`);
    const { exampleBrands } = await import(`${base}/src/brand/example-brand-kit.ts`);
    const { customerPdfPayload } = await import(`${base}/src/proposal/customer-pdf-download.ts`);
    const supply = proposalSupply(seedSupply(), true);
    const record = edgeCasesProposal(supply);
    const proposal = activateV4Rates(reconcileV4Rates(record, supply, record.updated), supply);
    const document = customerDocument(proposal, "trip-guide");
    return { id: record.id, ...customerPdfPayload({ document, layout: "trip-guide", brand: exampleBrands["fly-humare-saath"].kit,
      complete: quoteFor(proposal).complete, optionId: document.tiers?.[1]?.id }, "Edge cases") };
  }, base);
}

async function render(page: Page, payload: Payload) {
  const response = await page.request.post(`${base}/api/pdf`, { data: payload, timeout: 120_000 });
  expect(response.status(), await response.text().catch(() => "")).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/pdf");
  expect(response.headers()["content-disposition"]).toContain(`filename="${payload.fileName}.pdf"`);
  return response.body();
}

function expectCustomerPdf(pdf: Buffer, title: string) {
  expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  const { pages, compact: text } = readPdf(pdf);
  expect(pages.length).toBeGreaterThan(1);
  expect(text).toContain(compact(title));
  expect(text).not.toMatch(staffOnly);
}

test.describe.configure({ mode: "serial" });

test("an example renders to a multi-page customer PDF", async ({ page }) => {
  test.setTimeout(180_000);
  const payload = await examplePayload(page, "journey-bali", "travel-munk");
  expect(compact(JSON.stringify(payload))).not.toMatch(staffOnly);
  const pdf = await render(page, payload);
  expectCustomerPdf(pdf, payload.document.title);
  expect(readPdf(pdf).compact).toContain("TravelMunk");
});

test("the Edge cases proposal prints both options side by side, its own marked Your choice", async ({ page }) => {
  test.setTimeout(180_000);
  const payload = await edgeCasesPayload(page);
  expect(compact(JSON.stringify(payload))).not.toMatch(staffOnly);
  const pdf = await render(page, payload);
  expectCustomerPdf(pdf, payload.document.title);
  // "Where you'll stay" and "Getting around" print the compare columns, as on screen: both options with their
  // trip prices, "Your choice" on the option this PDF is for (Premium). The paper comparison table stays out.
  const text = readPdf(pdf).compact;
  expect(text).toContain("Comfort·₹");
  expect(text).toContain("Premium·₹");
  expect(text).toContain("Yourchoice");
  expect(text).not.toMatch(/Compareyouroptions|Sideby?side|InPremium:/i);
});

test("the service refuses staff records and bad input", async ({ page }) => {
  await page.goto(`${studio}&customerPreview=1&examplePreview=trip-guide`);
  const staff = await page.request.post(`${base}/api/pdf`, { data: { document: { title: "Trip", days: [{ services: [{ cost: 10 }] }] }, layout: "trip-guide" } });
  expect(staff.status()).toBe(400);
  expect((await staff.json()).error).toMatch(/Staff-only field/);
  expect((await page.request.post(`${base}/api/pdf`, { data: { document: { title: "Trip", days: [] }, layout: "poster" } })).status()).toBe(400);
  expect((await page.request.get(`${base}/api/pdf`)).status()).toBe(405);
});

test("the customer page downloads the server-rendered PDF", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(`${studio}&customerPreview=1&examplePreview=heritage-atlas`);
  // Desktop: the PDF control is in the header that appears once the cover has scrolled away.
  await page.locator(".cx-cover").evaluate((cover) => window.scrollTo(0, Math.ceil(cover.getBoundingClientRect().bottom + scrollY) + 8));
  const control = page.locator(".cx-header").getByRole("button", { name: "Save as PDF", exact: true });
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120_000 }), control.click()]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const pdf = Buffer.from(await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks)));
  expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  await expect(page.locator(".customer-itinerary-print-frame")).toHaveCount(0);
});

test("Builder Preview saves the Edge cases PDF, and falls back to print when the service is off", async ({ page }) => {
  test.setTimeout(240_000);
  const { id } = await edgeCasesPayload(page);
  await page.goto(`${studio}&proposal=${id}&section=Preview&theme=light&themeMode=light`);
  const save = page.getByRole("button", { name: "Save as PDF", exact: true });
  await expect(save).toBeEnabled({ timeout: 30_000 });
  const posted: string[] = [];
  page.on("request", (request) => { if (request.url().endsWith("/api/pdf")) posted.push(request.postData() ?? ""); });
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 150_000 }), save.click()]);
  expect(download.suggestedFilename()).toMatch(/^[\p{L}\p{N}-]+\.pdf$/u);
  expect(posted).toHaveLength(1);
  expect(compact(posted[0])).not.toMatch(staffOnly);

  // Service off: 501 → toast + the print dialog path (print stubbed).
  await page.route("**/api/pdf", (route) => route.fulfill({ status: 501, contentType: "application/json", body: JSON.stringify({ error: "pdf-unavailable" }) }));
  await page.evaluate(() => {
    new MutationObserver((_, observer) => {
      const frame = document.querySelector<HTMLIFrameElement>(".customer-itinerary-print-frame");
      if (!frame?.contentWindow) return;
      observer.disconnect();
      frame.contentWindow.print = () => { frame.dataset.printRequested = "true"; };
    }).observe(document.body, { childList: true });
  });
  await save.click();
  await expect(page.getByText("PDF service isn't on yet, opening print instead", { exact: true })).toBeVisible();
  await expect(page.locator(".customer-itinerary-print-frame")).toHaveAttribute("data-print-requested", "true", { timeout: 30_000 });
});
