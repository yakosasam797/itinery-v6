import { expect as baseExpect, test } from "@playwright/test";
import { preparePricedRajasthan } from "./fixtures/r-costing";

const expect = baseExpect.configure({ timeout: 15_000 });
test.setTimeout(60_000);

const r = "/proposal.html?version=ac&proposal=v4r-rajasthan";
const q = "/proposal.html?version=ab&proposal=v4q-rajasthan";
const title = "Across Rajasthan, from forts to lakes";

test("Preview is an in-record tab and Settings is the last proposal action", async ({ page }) => {
  await page.goto(`${r}&section=Overview`);
  const tabs = page.getByRole("tablist", { name: "Proposal sections" });
  await expect(tabs.getByRole("tab")).toHaveText([
    "Overview", "Itinerary", "Services", "Costing", "Inclusions & terms", "Preview", "Activity",
  ]);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page).toHaveURL(/\bsection=Preview/u);
  await expect(page.getByRole("tabpanel", { name: "Preview" })).toBeVisible();
  await expect(tabs.getByRole("tab", { name: "Preview", selected: true })).toBeVisible();

  const settings = page.getByRole("group", { name: "Proposal actions" }).getByRole("button", { name: "Settings", exact: true });
  await settings.click();
  await expect(page).toHaveURL(/\bsection=Settings/u);
  await expect(settings).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.getByRole("tab", { selected: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Proposal settings", exact: true })).toBeVisible();
  await page.goBack();
  await expect(tabs.getByRole("tab", { name: "Preview", selected: true })).toBeVisible();

  await tabs.getByRole("tab", { name: "Itinerary" }).click();
  await expect(settings).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => settings.evaluate((button) => ({
    previous: button.previousElementSibling?.getAttribute("aria-label"),
    last: button.nextElementSibling === null,
  }))).toEqual({ previous: "Customer view", last: true });
});

test("R opens three example versions and keeps the working draft editable after reload", async ({ page }) => {
  const draftName = "Rajasthan working draft edit";
  await page.goto(`${r}&section=Settings`);
  const name = page.getByRole("textbox", { name: "Proposal name", exact: true });
  await name.fill(draftName);
  await page.getByRole("button", { name: "Save proposal details" }).click();

  const switcher = page.getByRole("button", { name: /^Proposal version/ });
  const versions = page.getByRole("menu", { name: "Proposal versions" });
  const preview = page.getByRole("region", { name: "Customer preview" });
  for (const [number, status] of [[1, "Declined"], [2, "Changes requested"], [3, "Accepted"]] as const) {
    await switcher.click();
    await expect(versions.getByRole("menuitemradio")).toHaveCount(4);
    await versions.getByRole("menuitemradio", { name: new RegExp(`Version ${number}.*${status}`) }).click();
    await expect(preview.getByRole("heading", { name: "Customer preview", exact: true })).toBeVisible();
    await expect(preview.getByRole("heading", { name: title, exact: true }).first()).toBeVisible();
    await expect(switcher).toHaveAccessibleName(`Proposal version V${number}, ${status}`);
    await expect(preview.getByRole("button", { name: "Publish customer link" })).toHaveCount(0);
  }

  await switcher.click();
  await versions.getByRole("menuitemradio", { name: /Working draft/ }).click();
  await expect(preview).toHaveCount(0);
  await expect(switcher).toBeFocused();
  await expect(name).toHaveValue(draftName);
  await page.reload();
  await expect(name).toHaveValue(draftName);
  await expect(name).toBeEditable();
  await switcher.click();
  await expect(versions.getByRole("menuitemradio")).toHaveCount(4);
});

test("Customer view changes the saved proposal template while keeping the selected option", async ({ page }) => {
  await page.goto(`${r}&section=Itinerary&tier=premium`);
  const pane = page.getByRole("complementary", { name: "Customer view" });
  const toggle = page.getByRole("group", { name: "Proposal actions" }).getByRole("button", { name: "Customer view", exact: true });
  await expect(toggle).toBeVisible();
  if (await toggle.getAttribute("aria-pressed") !== "true") await toggle.click();
  await expect(pane).toBeVisible();
  await expect(pane.getByRole("heading", { name: "Customer view", exact: true })).toHaveCount(0);
  const picker = pane.getByRole("button", { name: "Proposal template: Journey atlas · Rajasthan" });
  await picker.click();
  const templates = page.getByRole("menu", { name: "Proposal templates" });
  await expect(templates.getByRole("menuitemradio", { name: "Journey atlas · Rajasthan" })).toBeChecked();
  await templates.getByRole("menuitemradio", { name: "Heritage atlas" }).click();
  await expect(pane.getByRole("button", { name: "Proposal template: Heritage atlas" })).toBeFocused();
  await expect(pane.locator("article[data-option-id]")).toHaveAttribute("data-customer-template", "heritage-atlas");
  await expect(pane.locator("article[data-option-id]")).toHaveAttribute("data-option-id", "premium");
  await expect(pane.getByRole("link", { name: "Open full preview" })).toHaveAttribute("href", /\bpreviewLayout=heritage-atlas\b/u);

  await page.goto(`${r}&section=Preview&tier=premium`);
  await expect(page.getByRole("radio", { name: "Heritage atlas", exact: true })).toBeChecked();
});

test("the two Rajasthan demos retain independent settings with both variants open", async ({ page, context }) => {
  await page.goto(`${q}&section=Settings`);
  const qSettings = page.getByRole("region", { name: "Proposal settings", exact: true });
  await expect(qSettings).toBeVisible();
  const preview = await context.newPage();
  await preview.goto(`${r}&section=Preview`);
  const tripGuide = preview.getByRole("radio", { name: "Trip guide", exact: true });
  await tripGuide.click();
  await expect(tripGuide).toBeChecked();
  await expect(page.getByRole("tab", { name: "Settings", selected: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Preview" })).toHaveCount(0);
  await expect(page.getByText(/Another tab changed/)).toHaveCount(0);

  await qSettings.getByRole("textbox", { name: "Proposal name" }).fill("Q workspace edit");
  await qSettings.getByRole("button", { name: "Save proposal details" }).click();
  await expect(page.getByRole("heading", { name: "Q workspace edit", exact: true })).toBeVisible();
  await expect(preview.getByText(/Another tab changed/)).toHaveCount(0);
  await preview.reload();
  await expect(preview.getByRole("heading", { name: title, exact: true }).first()).toBeVisible();
  await expect(tripGuide).toBeChecked();
  await page.goto(`${q}&section=Preview`);
  await expect(page.getByRole("radio", { name: "Journey atlas · Rajasthan", exact: true })).toBeChecked();
});

test("device and template changes keep the Rajasthan trip and selected option in preview and PDF", async ({ page }) => {
  await page.goto(`${r}&section=Preview&tier=premium`);
  const preview = page.getByRole("tabpanel", { name: "Preview" });
  const document = preview.locator("[data-staff-document] > article");
  const canvas = preview.locator(".v4-preview-canvas");
  await expect(document).toHaveAttribute("data-option-id", "premium");
  await expect(document.getByRole("heading", { name: title })).toBeVisible();
  await expect(document.getByText("Sample supplier", { exact: false })).toHaveCount(0);
  await preview.getByRole("radio", { name: "Desktop", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-device", "desktop");
  await preview.getByRole("radio", { name: "Mobile", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-device", "mobile");
  const guide = preview.getByRole("radio", { name: "Trip guide", exact: true });
  await preview.getByRole("radio", { name: "Journey atlas · Rajasthan", exact: true }).press("ArrowUp");
  await expect(guide).toBeChecked();
  await guide.press("ArrowRight");
  const heritage = preview.getByRole("radio", { name: "Heritage atlas", exact: true });
  await expect(heritage).toBeChecked();
  await expect(heritage).toBeFocused();
  await expect(document).toHaveAttribute("data-option-id", "premium");
  await expect(document.getByRole("heading", { name: title })).toBeVisible();
  await page.reload();
  await expect(heritage).toBeChecked();

  const [client] = await Promise.all([
    page.waitForEvent("popup"), preview.getByRole("button", { name: "Open client preview" }).click(),
  ]);
  await expect(client).toHaveURL(/customerPreview=1.*previewLayout=heritage-atlas/);
  await expect(client.locator("article[data-option-id]")).toHaveAttribute("data-option-id", "premium");
  await expect(client.getByRole("button", { name: /^Preview content:/ })).toHaveCount(0);
  await expect(client.locator("[data-qr]")).toHaveCount(0);
  await client.close();

  await page.route("**/api/pdf", (route) => route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4" }));
  const requestPromise = page.waitForRequest("**/api/pdf");
  const downloadPromise = page.waitForEvent("download");
  await preview.getByRole("button", { name: "Download PDF" }).click();
  const payload = (await requestPromise).postDataJSON();
  expect(payload).toMatchObject({ layout: "heritage-atlas", optionId: "premium", omitOnlineLink: true, document: { title } });
  expect(payload.document.tiers.map(({ id }: { id: string }) => id)).toEqual(["comfort", "premium"]);
  expect(JSON.stringify(payload.document)).not.toMatch(/internalNote|Sample supplier|Illustrative supplier cost|sellingPackage/);
  expect((await downloadPromise).suggestedFilename()).toMatch(/Premium\.pdf$/);
});

test("Share reviews a frozen version before the explicit publish action", async ({ page }) => {
  let publishRequests = 0;
  await page.route("**/api/proposal-l/publish", async (route) => {
    publishRequests += 1;
    expect(route.request().postDataJSON()).toMatchObject({
      proposalId: "v4r-rajasthan", version: "ab",
      document: { title, customerLayout: "journey-rajasthan" },
    });
    await route.fulfill({ json: { token: "mock-r-link", variantB: true, published: "2026-12-02T12:00:00.000Z" } });
  });
  await page.goto(`${r}&section=Preview`);
  await preparePricedRajasthan(page);
  const preview = page.getByRole("tabpanel", { name: "Preview" });
  await preview.getByRole("button", { name: "Share", exact: true }).click();
  const publish = page.getByRole("button", { name: "Publish customer link" });
  await expect(publish).toBeVisible();
  expect(publishRequests).toBe(0);
  await publish.click();
  await expect(page.getByRole("link", { name: "Open published customer link" })).toHaveAttribute("href", /version=ab&share=mock-r-link/);
  expect(publishRequests).toBe(1);
});

test("mobile dark Preview keeps the device, template and Settings controls available", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${r}&section=Preview&theme=dark`);
  const preview = page.getByRole("tabpanel", { name: "Preview" });
  await expect(preview).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await preview.getByRole("radio", { name: "Desktop", exact: true }).click();
  await expect(preview.locator(".v4-preview-canvas")).toHaveAttribute("data-device", "desktop");
  await expect(preview.locator(".v4-preview-frame")).toHaveCSS("overflow-y", "clip");
  const more = preview.getByRole("button", { name: "More preview actions" });
  await more.click();
  await page.getByRole("menuitem", { name: "View at actual size" }).click();
  const desktop = preview.getByRole("region", { name: "Desktop preview at actual size" });
  await expect(desktop).toHaveCSS("overflow-x", "auto");
  await expect(desktop.locator("[data-staff-document]")).toHaveCSS("zoom", "1");
  expect(await page.locator("html").evaluate((element) => element.scrollWidth)).toBe(390);
  await more.click();
  await page.getByRole("menuitem", { name: "Fit preview to width" }).click();
  await expect(preview.locator(".v4-preview-frame")).toHaveCSS("overflow-y", "clip");
  await preview.getByRole("radio", { name: "Mobile", exact: true }).click();
  await expect(preview.locator(".v4-preview-frame")).toHaveCSS("overflow-y", "visible");
  await preview.getByRole("button", { name: /^Template:/ }).click();
  await page.getByRole("radio", { name: "Trip guide", exact: true }).click();
  await expect(preview.getByRole("button", { name: "Template: Trip guide" })).toBeVisible();
  const settings = page.getByRole("group", { name: "Proposal actions" }).getByRole("button", { name: "Settings", exact: true });
  await expect(settings).toBeVisible();
  await page.goto(`${r}&section=Settings&theme=dark`);
  await expect(page.getByRole("region", { name: "Proposal settings", exact: true })).toBeVisible();
  await expect(settings).toHaveAttribute("aria-pressed", "true");
});
