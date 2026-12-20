import { expect, test } from "@playwright/test";

const record = "/proposal.html?version=y&proposal=v4n-rajasthan";

test("overview fills the record and links to the unfiltered itinerary", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto(`${record}&section=Overview`);
  const summary = page.getByRole("heading", { name: "Itinerary summary" });
  const requirements = page.getByRole("region", { name: "Trip requirements", exact: true });
  const travellers = page.getByRole("region", { name: "Travellers", exact: true });
  const price = page.getByRole("region", { name: "Proposal price", exact: true });
  await expect(summary).toBeVisible();
  await expect(requirements).toBeVisible();
  await expect(travellers.getByRole("heading", { name: "Lead traveller contact" })).toBeAttached();
  await expect(page.getByRole("tabpanel").getByText("Nikhil Mehta").first()).toBeVisible();
  await expect(page.getByText("Price pending", { exact: true })).toBeVisible();
  const width = await page.getByRole("tabpanel").evaluate((panel) => panel.clientWidth);
  const overview = await page.locator(".n-overview").evaluate((panel) => panel.clientWidth);
  expect(overview).toBeGreaterThan(width - 12);
  const [requirementsBox, travellersBox, summaryBox, priceBox] = await Promise.all([
    requirements.boundingBox(), travellers.boundingBox(), summary.boundingBox(), price.boundingBox(),
  ]);
  expect(requirementsBox!.y).toBeCloseTo(travellersBox!.y, 0);
  expect(requirementsBox!.x).toBeLessThan(travellersBox!.x);
  expect(requirementsBox!.y).toBeLessThan(summaryBox!.y);
  expect(requirementsBox!.y).toBeLessThan(priceBox!.y);

  await page.getByRole("tab", { name: "Services", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Stays" })).toBeVisible();
  await page.getByRole("tab", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Open itinerary" }).click();
  await expect(page.getByRole("tab", { name: "Itinerary", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Stays" })).toHaveCount(0);
});

test("settings validates and saves quote validity, opens related settings, and restores an archive", async ({ page }) => {
  await page.goto(`${record}&section=Settings`);
  const settingsNav = page.getByRole("navigation", { name: "Proposal settings sections" });
  const sharing = settingsNav.getByRole("button", { name: /^Sharing/ });
  const lifecycle = settingsNav.getByRole("button", { name: /^Lifecycle/ });
  await expect(settingsNav.getByRole("button", { name: /^General/ })).toHaveAttribute("aria-current", "page");
  await page.getByLabel("Proposal name").fill("Rajasthan heritage family proposal");
  await page.getByRole("button", { name: "Save proposal details" }).click();
  await expect(page.getByRole("heading", { name: "Rajasthan heritage family proposal", exact: true })).toBeVisible();
  await sharing.click();
  const validity = page.getByLabel("Valid for");
  await validity.fill("0");
  await page.getByRole("button", { name: "Save validity" }).click();
  await expect(page.getByText("Enter a whole number from 1 to 365.")).toBeVisible();
  await validity.fill("120");
  await validity.press("Enter");
  await expect(validity).toBeFocused();
  await page.reload();
  await expect(validity).toHaveValue("120");

  await settingsNav.getByRole("button", { name: /^Presentation/ }).click();
  await expect(page.getByRole("heading", { name: "The cover" })).toBeVisible();
  await sharing.click();
  const versions = page.getByRole("button", { name: "View customer versions" });
  await versions.click();
  await expect(page.getByRole("heading", { name: "Customer versions" })).toBeVisible();
  await page.getByRole("button", { name: "Back to sharing" }).click();
  await expect(versions).toBeFocused();
  await settingsNav.getByRole("button", { name: /^Presentation/ }).click();
  await page.getByRole("button", { name: "Open inclusions and terms" }).click();
  await expect(page.getByRole("tab", { name: "Inclusions & terms" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await lifecycle.click();
  const archive = page.getByRole("button", { name: "Archive proposal", exact: true });
  await archive.click();
  const confirm = page.getByRole("alertdialog", { name: "Archive this proposal?" });
  await confirm.getByRole("button", { name: "Keep proposal" }).click();
  await archive.click();
  await confirm.getByRole("button", { name: "Archive proposal" }).click();
  await sharing.click();
  await expect(validity).toBeDisabled();
  await lifecycle.click();
  await page.getByRole("button", { name: "Restore proposal", exact: true }).click();
  await expect(archive).toBeEnabled();
  await sharing.click();
  await expect(validity).toBeEnabled();
});

test("route, tiers, customer view and history controls only appear on Itinerary", async ({ page }) => {
  await page.goto(`${record}&section=Itinerary`);
  const tools = page.getByRole("group", { name: "Route, options and customer view" });
  const history = page.getByRole("group", { name: "Undo and redo" });
  await expect(page.getByRole("tab", { name: "Itinerary", exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(tools).toBeVisible();
  await expect(history).toBeVisible();

  for (const name of ["Overview", "Services", "Costing", "Inclusions & terms", "Activity", "Settings"]) {
    await page.getByRole("tab", { name, exact: true }).click();
    await expect(tools).toHaveCount(0);
    await expect(history).toHaveCount(0);
  }
  await page.getByRole("tab", { name: "Itinerary", exact: true }).click();
  await expect(tools).toBeVisible();
  await expect(history).toBeVisible();
});
