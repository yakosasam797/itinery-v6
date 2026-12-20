import { expect, test, type Locator } from "@playwright/test";

const previewUrl = "/proposal.html?version=ag&proposal=v4t-rajasthan&section=Preview&journeyLayout=editable-worksheet&brand=travel-munk";

async function expectDecisionInside(document: Locator, scrollport: Locator) {
  const decision = document.locator(".cx-b-decision");
  await document.locator(".cx-day").nth(3).scrollIntoViewIfNeeded();
  await expect(decision).toHaveAttribute("data-visible", "");
  await expect.poll(async () => {
    const [bar, panel, viewport] = await Promise.all([decision.boundingBox(), document.boundingBox(), scrollport.boundingBox()]);
    return Boolean(bar && panel && viewport && bar.x >= panel.x - 1
      && bar.x + bar.width <= panel.x + panel.width + 1
      && bar.y >= viewport.y - 1 && bar.y + bar.height <= viewport.y + viewport.height + 1);
  }).toBe(true);
}

for (const width of [1440, 390]) {
  test(`the V5 F decision bar stays within the staff preview at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(previewUrl);
    const document = page.locator(".journey-preview-document");
    const scrollport = page.locator(".pt-shell__scroll");
    await expectDecisionInside(document, scrollport);
    await expect(document.locator(".cx-b-decision")).toHaveCSS("position", "sticky");
  });
}

test("V5 F customer preview switches to phone width and returns to the proposal", async ({ page }) => {
  await page.goto(previewUrl);
  const coverTitle = "Across Rajasthan with a newly saved cover";
  await page.getByRole("button", { name: "More preview actions" }).click();
  await page.getByRole("menuitem", { name: "Edit cover" }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill(coverTitle);
  await page.getByRole("button", { name: "Back to Preview" }).click();
  const [client] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("button", { name: "Customer view", exact: true }).click(),
  ]);
  const frame = client.locator(".journey-customer-preview__frame");
  const toolbar = client.locator(".journey-customer-preview__toolbar");
  const back = toolbar.getByRole("link", { name: "Back to proposal preview" });
  await expect(frame.getByRole("heading", { level: 1 })).toHaveText(coverTitle);
  await expect(back).toBeVisible();
  const desktopWidth = await frame.evaluate((element) => element.getBoundingClientRect().width);

  await toolbar.getByRole("button", { name: "View mobile preview" }).click();
  await expect(client.locator("main")).toHaveAttribute("data-preview-device", "mobile");
  await expect.poll(() => frame.evaluate((element) => element.getBoundingClientRect().width)).toBe(390);
  await frame.locator(".cx-day").nth(3).scrollIntoViewIfNeeded();
  const decision = frame.locator(".cx-b-decision");
  await expect(decision).toHaveAttribute("data-visible", "");
  await expect.poll(async () => {
    const [bar, panel] = await Promise.all([decision.boundingBox(), frame.boundingBox()]);
    return Boolean(bar && panel && bar.x >= panel.x && bar.x + bar.width <= panel.x + panel.width);
  }).toBe(true);
  await toolbar.getByRole("button", { name: "View desktop preview" }).click();
  await expect.poll(() => frame.evaluate((element) => element.getBoundingClientRect().width)).toBe(desktopWidth);
  const publicUrl = new URL(client.url());
  publicUrl.searchParams.delete("staff");

  await back.click();
  await expect(client.getByRole("button", { name: "Customer view", exact: true })).toBeVisible();
  await expect(client).toHaveURL(/section=Preview/);
  expect(new URL(client.url()).searchParams.has("customerPreview")).toBe(false);

  await client.goto(publicUrl.href);
  await expect(client.locator(".cx-itinerary")).toBeVisible();
  await expect(toolbar).toHaveCount(0);
});
