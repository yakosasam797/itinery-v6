import { expect as baseExpect, test } from "@playwright/test";

const expect = baseExpect.configure({ timeout: 15_000 });
test.setTimeout(60_000);
const rajasthan = "/proposal.html?version=ad&proposal=v4s-rajasthan";
const title = "Across Rajasthan, from forts to lakes";
const sections = ["Overview", "Itinerary", "Services", "Costing", "Inclusions & terms", "Preview", "Activity"];

test("saved transport charges keep their width and the supplier field is optional", async ({ page }) => {
  await page.goto(`${rajasthan}&section=Costing&tier=comfort`);
  await page.getByRole("button", { name: "View supplier details for Private car for Jaipur sightseeing", exact: true }).click();
  const editor = page.locator("#proposal-service-costing");
  const charges = editor.getByRole("group", { name: "Transport charges", exact: true });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(charges.getByText("Base package", { exact: true })).toBeVisible();
    await expect(charges.getByText("Extra hours", { exact: true })).toBeVisible();
    await expect(charges.getByText("Extra kilometres", { exact: true })).toBeVisible();
    const size = await charges.evaluate((element) => ({ width: element.clientWidth, parentWidth: element.parentElement!.clientWidth }));
    expect(size.width).toBeGreaterThan(size.parentWidth * 0.85);
    expect(await page.locator("html").evaluate(({ scrollWidth }) => scrollWidth)).toBe(width);
  }
  await expect(editor.getByText(/Agency data|Vendor quote/)).toHaveCount(0);
  await editor.getByRole("button", { name: "Edit cost", exact: true }).click();
  const supplier = editor.getByRole("textbox", { name: /^Supplier\b/ });
  await supplier.fill("Jaipur fleet");
  await editor.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(editor.getByText("Cost saved", { exact: true })).toBeVisible();
  await supplier.clear();
  await editor.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(editor.getByText("Cost saved", { exact: true })).toBeVisible();
});

for (const width of [1440, 1280, 390]) {
  test(`option and service switches support keyboard navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${rajasthan}&section=Itinerary&tier=comfort`);
    const options = page.getByRole("radiogroup", { name: "Proposal options", exact: true });
    await options.getByRole("radio", { name: "Comfort", exact: true }).press("ArrowRight");
    await expect(options.getByRole("radio", { name: "Premium", exact: true })).toBeChecked();
    const tabs = page.getByRole("tablist", { name: "Proposal sections" });
    const openSection = async (name: string) => {
      const tab = tabs.getByRole("tab", { name, exact: true });
      if (await tab.isVisible()) {
        await tab.click();
      } else {
        await page.getByRole("button", { name: /^More sections:/ }).click();
        await page.getByRole("menuitem", { name, exact: true }).click();
      }
    };
    await openSection("Services");
    const services = page.getByRole("radiogroup", { name: "Services", exact: true });
    await services.getByRole("radio", { name: "Stays", exact: true }).press("ArrowRight");
    await expect(services.getByRole("radio", { name: "Flights", exact: true })).toBeChecked();
    await expect(page.getByRole("tabpanel", { name: "Flights", exact: true })).toBeVisible();
    await openSection("Costing");
    await expect(options.getByRole("radio", { name: "Premium", exact: true })).toBeChecked();
    await expect(page.getByRole("button", { name: "Manage options", exact: true })).toBeVisible();
    expect(await page.locator("html").evaluate(({ scrollWidth }) => scrollWidth)).toBe(width);
  });
}

test("Costing and stay details show the same room and bedding facts", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`${rajasthan}&section=Costing&tier=comfort`);
  await page.getByRole("button", { name: "View supplier details for Samode Haveli", exact: true }).click();
  const editor = page.locator("#proposal-service-costing");
  await editor.getByText(/^Rooms & travellers/).click();
  const verifyRooms = async (scope: typeof editor) => {
    const room = (number: string) => scope.getByRole("listitem").filter({ hasText: `Room ${number}` });
    await expect(room("01").getByText("without bed", { exact: true })).toBeVisible();
    await expect(room("02").getByText(/ages 13 and 14/)).toBeVisible();
    await expect(room("02").getByText(/guardian arrangements/)).toBeVisible();
    await expect(room("03").getByText("2 adults", { exact: true })).toBeVisible();
    await expect(room("04").getByText("with extra bed", { exact: true })).toBeVisible();
    await expect(room("04").getByText("sharing a bed", { exact: true })).toBeVisible();
  };
  await verifyRooms(editor);

  await page.goto(`${rajasthan}&section=Itinerary&tab=stay&tier=comfort`);
  const firstDay = page.getByRole("list", { name: "Day 1 plan", exact: true });
  await firstDay.getByRole("button", { name: "Samode Haveli. View details", exact: true }).click();
  const requirements = page.getByRole("region", { name: /^Requirement/ });
  await expect(requirements.getByText("Rooms at this hotel", { exact: true })).toBeVisible();
  await verifyRooms(requirements);
  expect(await page.locator("html").evaluate(({ scrollWidth }) => scrollWidth)).toBe(390);
});

test("Activity keeps searchable attachment history without file management", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${rajasthan}&section=Activity&theme=dark`);
  const timeline = page.getByRole("region", { name: "Activity timeline" });
  const search = timeline.getByRole("searchbox", { name: "Search activity" });
  await expect(page.getByRole("heading", { name: "Activity history" })).toHaveCount(0);
  await expect(search).toBeVisible();
  await page.evaluate(async () => {
    const attachmentModule = "/src/proposal/v4n/n-attachments.ts";
    const { addProposalAttachment } = await import(attachmentModule) as typeof import("../site/src/proposal/v4n/n-attachments");
    await addProposalAttachment("v4s-rajasthan", new File(["%PDF-1.7"], "Supplier quote.pdf", { type: "application/pdf" }), "Vimal Joseph");
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Files", exact: true })).toHaveCount(0);
  await search.fill("supplier quote.pdf");
  await expect(timeline.getByText("Attached a file", { exact: true })).toBeVisible();
  await expect(timeline.getByText("Supplier quote.pdf", { exact: true })).toBeVisible();
  await search.fill("an event that does not exist");
  await expect(timeline.getByText("No matching activity")).toBeVisible();
  await timeline.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(search).toBeFocused();
  expect(await page.locator("html").evaluate(({ scrollWidth }) => scrollWidth)).toBe(390);
});

test("Sharing manages versions directly and protects customer history", async ({ page }) => {
  await page.goto(`${rajasthan}&section=Settings&settings=sharing`);
  const settings = page.getByRole("region", { name: "Proposal settings", exact: true });
  const nav = settings.getByRole("navigation", { name: "Proposal settings sections" });
  for (const section of ["General", "Presentation", "Lifecycle", "Sharing"]) {
    await nav.getByRole("button", { name: section, exact: true }).click();
    await expect(settings.getByRole("heading", { name: section, exact: true })).toHaveCount(0);
  }
  const versions = settings.getByRole("region", { name: "Customer versions", exact: true });
  await expect(versions).toBeVisible();
  await expect(settings.getByText("Quote validity and saved customer versions")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Back to sharing" })).toHaveCount(0);
  await expect(settings.getByRole("spinbutton", { name: "Valid for" })).toBeVisible();
  const actions = (number: number) => versions.getByRole("button", { name: `Actions for Version ${number}`, exact: true });
  const menu = page.getByRole("menu");

  await actions(3).click();
  await expect(menu.getByRole("menuitem", { name: /^Delete version/ })).toBeDisabled();
  await menu.getByRole("menuitem", { name: /^Duplicate version/ }).click();
  await expect(actions(4)).toBeVisible();
  await expect(versions.getByText("Accepted", { exact: true })).toBeVisible();
  await actions(4).click();
  await menu.getByRole("menuitem", { name: /^Delete version/ }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete Version 4?" });
  await confirm.getByRole("button", { name: "Delete version", exact: true }).click();
  await expect(actions(4)).toHaveCount(0);
  await actions(3).click();
  await menu.getByRole("menuitem", { name: /^Duplicate version/ }).click();
  await expect(actions(5)).toBeVisible();
  await page.reload();
  await expect(actions(5)).toBeVisible();
  await expect(actions(4)).toHaveCount(0);
});

test("the new Rajasthan proposal starts with a lead contact and both options completely priced", async ({ page }) => {
  await page.goto(`${rajasthan}&section=Overview`);

  const travellers = page.getByRole("region", { name: "Travellers", exact: true });
  await expect(travellers.getByRole("heading", { name: "Lead traveller contact" })).toBeVisible();
  await expect(travellers.getByRole("link", { name: /@example\.(com|test|org)/ })).toBeVisible();
  await expect(travellers.locator('a[href^="tel:"]')).toBeVisible();
  const prices = page.getByRole("region", { name: "Proposal price" });
  await expect(prices.getByText(/₹[\d,]+/)).toHaveCount(2);
  await expect(prices.getByText("Price pending")).toHaveCount(0);

  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  const pricing = page.getByRole("region", { name: "Customer price" });
  const serviceCosts = page.getByRole("region", { name: "Service costs" });
  await expect(serviceCosts.getByRole("button", { name: "Edit cost for Samode Haveli" })).toBeVisible();
  const comfort = await pricing.getByText(/₹[\d,]+/).first().innerText();
  for (const option of ["Comfort", "Premium"]) {
    await page.getByRole("radiogroup", { name: "Proposal options" }).getByRole("radio", { name: option, exact: true }).click();
    await expect(serviceCosts.getByText("Needs cost", { exact: true })).toHaveCount(0);
    await expect(serviceCosts.getByRole("button", { name: /^Enter cost for/ })).toHaveCount(0);
    await expect(pricing.getByRole("button", { name: "Edit selling price" })).toBeEnabled();
  }
  await expect(pricing.getByText(/₹[\d,]+/).first()).not.toHaveText(comfort);
});

test("outstation transport recalculates the selected option and prepares a private quote request", async ({ page }) => {
  await page.goto(`${rajasthan}&section=Costing&tier=comfort`);
  const costs = page.getByRole("region", { name: "Service costs" });
  const transport = costs.getByRole("region", { name: "Transport", exact: true });
  const name = "Private drive to Jodhpur";
  const row = transport.getByRole("listitem").filter({
    has: page.getByRole("button", { name: `View supplier details for ${name}`, exact: true }),
  });
  await expect(row).toContainText("₹42,900");
  const editCost = row.getByRole("button", { name: `Edit cost for ${name}` });
  const requestQuote = row.getByRole("button", { name: `Request quote for ${name}` });
  await expect(editCost).toHaveClass(/pt-button--brand/);
  await expect(requestQuote).toHaveClass(/pt-button--secondary/);
  await editCost.click();
  const editor = page.locator("#proposal-service-costing");
  await expect(editor.getByRole("combobox", { name: "Billing method" })).toHaveText("Per kilometre");
  await editor.getByRole("spinbutton", { name: "Trip kilometres per vehicle" }).fill("865");
  await expect(editor.getByRole("listitem").filter({ hasText: "Billable kilometres" })).toContainText("900 km per vehicle");
  await expect(editor.getByRole("listitem").filter({ hasText: "Calculated supplier cost" })).toContainText("₹50,100");
  await editor.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(row).toContainText("₹50,100");
  await page.reload();
  await expect(row).toContainText("₹50,100");

  await requestQuote.click();
  const request = await editor.getByRole("textbox", { name: "Vendor request" }).inputValue();
  expect(request).toContain("Toyota Innova Crysta");
  expect(request).toMatch(/6 passenger seats per vehicle|12 passenger seats/i);
  expect(request).toContain("Ranakpur");
  expect(request).not.toMatch(/₹|50,100|agency data/i);
  await editor.getByRole("button", { name: "Close editor" }).click();

  await page.getByRole("radiogroup", { name: "Proposal options" }).getByRole("radio", { name: "Premium", exact: true }).click();
  await expect(transport).toContainText("Force Traveller");
  await expect(transport.getByText("₹50,100", { exact: true })).toHaveCount(0);
});

test("saved versions open the full workspace and edits can be saved independently", async ({ page }) => {
  await page.goto(`${rajasthan}&section=Overview`);
  const tabs = page.getByRole("tablist", { name: "Proposal sections" });
  const switcher = page.getByRole("button", { name: /^Proposal version/ });
  const menu = page.getByRole("menu", { name: "Proposal versions" });
  const choose = async (name: RegExp) => {
    await switcher.click();
    await menu.getByRole("menuitemradio", { name }).click();
  };

  await choose(/Version 2.*Changes requested/);
  await expect(page).toHaveURL(/revision=/);
  await expect(page.getByText(/^Editing from Version 2/)).toBeVisible();
  await expect(tabs.getByRole("tab")).toHaveText(sections);
  for (const name of sections.slice(1)) {
    await tabs.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByRole("tabpanel", { name: name === "Services" ? "Stays" : name, exact: true })).toBeVisible();
    await expect(page).toHaveURL(/revision=/);
  }

  await page.getByRole("group", { name: "Proposal actions" }).getByRole("button", { name: "Settings", exact: true }).click();
  const field = page.getByRole("textbox", { name: "Proposal name", exact: true });
  await field.fill("Rajasthan revised offer");
  await page.getByRole("button", { name: "Save proposal details", exact: true }).click();
  await page.getByRole("button", { name: "Save proposal", exact: true }).click();
  await expect(page.getByText("Proposal saved", { exact: true })).toBeVisible();

  await tabs.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("tabpanel", { name: "Preview" });
  const customerDocument = preview.locator("[data-staff-document]");
  await expect(customerDocument.getByRole("heading", { name: "Rajasthan revised offer" })).toBeVisible();
  await expect(customerDocument.getByText(/supplier cost|agency data|vendor quote/i)).toHaveCount(0);
  const [client] = await Promise.all([
    page.waitForEvent("popup"), preview.getByRole("button", { name: "Open client preview" }).click(),
  ]);
  const clientDocument = client.locator("article.cx-itinerary");
  await expect(clientDocument.getByRole("heading", { name: "Rajasthan revised offer" })).toBeVisible();
  await client.setViewportSize({ width: 390, height: 844 });
  const device = client.getByRole("radiogroup", { name: "Preview device" });
  await expect(device.getByRole("radio", { name: "Mobile" })).toBeChecked();
  await device.getByRole("radio", { name: "Desktop" }).click();
  await expect.poll(() => clientDocument.evaluate((node) => node.clientWidth)).toBeGreaterThanOrEqual(1024);
  expect(await client.locator("html").evaluate((node) => node.scrollWidth)).toBe(390);
  await device.getByRole("radio", { name: "Mobile" }).click();
  await expect.poll(() => clientDocument.evaluate((node) => node.clientWidth)).toBeLessThanOrEqual(390);
  await client.getByRole("link", { name: "Back to proposal preview" }).click();
  await expect(client).toHaveURL(/revision=/);
  await expect(client.getByRole("tabpanel", { name: "Preview" }).locator("[data-staff-document]")
    .getByRole("heading", { name: "Rajasthan revised offer" })).toBeVisible();
  await client.close();

  await page.route("**/api/pdf", (route) => route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4" }));
  const [pdf, download] = await Promise.all([
    page.waitForRequest("**/api/pdf"),
    page.waitForEvent("download"),
    preview.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  const payload = pdf.postDataJSON();
  expect(payload.document.title).toBe("Rajasthan revised offer");
  expect(JSON.stringify(payload.document)).not.toMatch(/commercialOptions|versionDrafts|agency-data/);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);

  await choose(/Working draft/);
  await expect(page).not.toHaveURL(/revision=/);
  await expect(customerDocument.getByRole("heading", { name: title })).toBeVisible();
  await choose(/Version 2.*Changes requested/);
  await page.reload();
  await expect(customerDocument.getByRole("heading", { name: "Rajasthan revised offer" })).toBeVisible();

  await switcher.click();
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: /^Save as new version/ }).click();
  await expect(page.getByText(/Version 4 saved/)).toBeVisible();
  await choose(/Version 4.*Saved/);
  await expect(customerDocument.getByRole("heading", { name: "Rajasthan revised offer" })).toBeVisible();
});


test("Share publishes, copies and exports from a modal on the Preview tab", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let publishRequests = 0;
  await page.route("**/api/proposal-l/publish", async (route) => {
    publishRequests += 1;
    const payload = route.request().postDataJSON();
    expect(payload).toMatchObject({
      proposalId: "v4s-rajasthan", version: "ab",
      document: { title, customerLayout: "journey-rajasthan" },
    });
    expect(JSON.stringify(payload.document)).not.toMatch(/supplierTotal|commercialOptions|Sample supplier/);
    await route.fulfill({ json: { token: "mock-s-link", variantB: true, published: "2026-12-02T12:00:00.000Z" } });
  });
  await page.goto(`${rajasthan}&section=Preview`);
  const preview = page.getByRole("tabpanel", { name: "Preview" });
  const share = preview.getByRole("button", { name: "Share", exact: true });
  await expect(share).toBeVisible();
  const previewUrl = page.url();
  await share.click();
  const modal = page.getByRole("dialog", { name: "Share proposal" });
  const publish = modal.getByRole("button", { name: "Publish customer link" });
  await expect(publish).toBeVisible();
  await expect(page).toHaveURL(previewUrl);
  expect(publishRequests).toBe(0);

  await publish.click();
  const link = modal.getByRole("textbox", { name: "Customer link" });
  await expect(link).toHaveValue(/version=ab&share=mock-s-link$/);
  await modal.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(modal.getByRole("status")).toHaveText("Link copied.");
  const href = await page.evaluate(() => navigator.clipboard.readText());
  await expect(link).toHaveValue(href);

  await page.route("**/api/pdf", (route) => route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4" }));
  const [pdf, download] = await Promise.all([
    page.waitForRequest("**/api/pdf"), page.waitForEvent("download"),
    modal.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  expect(pdf.postDataJSON()).toMatchObject({ document: { title }, omitOnlineLink: true });
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);

  await page.evaluate(() => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "contentWindow")!;
    Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
      ...descriptor,
      get(this: HTMLIFrameElement) {
        const frameWindow = descriptor.get!.call(this) as Window | null;
        if (frameWindow && this.classList.contains("customer-itinerary-print-frame")) {
          frameWindow.print = () => {
            document.documentElement.dataset.printed = frameWindow.document.querySelector("article h1")?.textContent ?? "";
            frameWindow.dispatchEvent(new Event("afterprint"));
          };
        }
        return frameWindow;
      },
    });
  });
  await modal.getByRole("button", { name: "Print", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-printed", title);
  await modal.getByRole("button", { name: "Back", exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(share).toBeFocused();
  await expect(page).toHaveURL(previewUrl);
  await share.click();
  await expect(link).toHaveValue(href);
  expect(publishRequests).toBe(1);
});
