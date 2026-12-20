import { expect, test } from "@playwright/test";
import { preparePricedRajasthan } from "./fixtures/r-costing";

const record = "/proposal.html?version=ac&proposal=v4r-rajasthan";

test("R saves GST, TCS and family payments without changing the other option", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(`${record}&section=Costing&tier=comfort`);
  await preparePricedRajasthan(page);
  const comfort = page.getByRole("group", { name: "Customer price for Comfort" });
  await expect(comfort.getByText("GST (5%)", { exact: true })).toBeVisible({ timeout: 20_000 });
  await comfort.getByRole("button", { name: "Edit selling price" }).click();
  await expect(page.getByRole("combobox", { name: "Pricing method" })).toHaveText("Fixed price");
  await page.getByRole("combobox", { name: "GST on fixed price" }).click();
  await page.getByRole("option", { name: "Added to the price" }).click();
  await page.getByLabel("Price before GST", { exact: true }).fill("541200");
  await page.getByRole("combobox", { name: "TCS", exact: true }).click();
  await page.getByRole("option", { name: "Enter a rate" }).click();
  await page.getByLabel("TCS rate", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Save selling price", exact: true }).click();
  await expect(comfort.getByText("TCS (2%)", { exact: true })).toBeVisible();

  await comfort.getByText("Price details", { exact: true }).click();
  await comfort.getByRole("button", { name: "Edit payment schedule" }).click();
  await page.getByRole("combobox", { name: "Who pays" }).click();
  await page.getByRole("option", { name: "Each family" }).click();
  await expect(page.getByRole("table", { name: "What each family pays" }).getByRole("row")).toHaveCount(3);

  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("tabpanel", { name: "Preview" });
  const [client] = await Promise.all([
    page.waitForEvent("popup"), preview.getByRole("button", { name: "Open client preview" }).click(),
  ]);
  const familyPayments = client.locator("#payments");
  await expect(familyPayments.getByRole("heading", { name: "Maya's family" })).toBeVisible();
  await expect(familyPayments.getByRole("heading", { name: "Arjun's family" })).toBeVisible();
  await client.setViewportSize({ width: 390, height: 844 });
  await expect(familyPayments.getByRole("radiogroup", { name: "Payment family" }).getByRole("radio")).toHaveCount(2);
  await expect(client.locator("article[data-option-id]")).toHaveAttribute("data-option-id", "comfort");
  await client.close();

  await page.goto(`${record}&section=Costing&tier=premium`);
  const premium = page.getByRole("group", { name: "Customer price for Premium" });
  await expect(premium.getByText("TCS (0%)", { exact: true })).toBeVisible();
  await premium.getByRole("button", { name: "Edit selling price" }).click();
  await expect(page.getByRole("combobox", { name: "GST on fixed price" })).toHaveText("Included in the price");
});

test("R opens the hotel picker for the same day from Costing", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(`${record}&section=Costing&tier=comfort`);
  await page.getByRole("button", { name: "View supplier details for Clarks Safari Pushkar" }).click({ timeout: 20_000 });
  await page.getByText(/^Rooms & travellers/).click();
  await page.getByRole("button", { name: "Add another hotel", exact: true }).click();
  await expect(page).toHaveURL(/\bsection=Itinerary\b.*\badd=stay\b|\badd=stay\b.*\bsection=Itinerary\b/);
  const search = page.getByPlaceholder("Search hotels by name or area");
  await expect(search).toBeVisible();
  await expect(page.locator(".lb-panel")).toContainText("Pushkar");
  const day = await page.locator(".mt-day").nth(3).getAttribute("id");
  await expect.poll(() => new URL(page.url()).searchParams.get("day")).toBe(day?.replace(/^mt-day-/, ""));
});
