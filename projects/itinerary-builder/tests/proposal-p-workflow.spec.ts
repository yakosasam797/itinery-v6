import { expect, test } from "@playwright/test";

const proposal = "/proposal.html?version=aa&proposal=v4p-rajasthan";

test.use({ actionTimeout: 15_000 });

test("the authored breakdown reconciles and stays separate from supplier costs", async ({ page, context }) => {
  await page.goto(`${proposal}&section=Costing`);
  await expect(page.getByText("Detailed breakdown", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("₹97,125", { exact: true })).toBeVisible();

  const customer = await context.newPage();
  await customer.goto(`${proposal}&customerPreview=1&previewLayout=journey-rajasthan&brand=travel-munk`);
  await customer.getByRole("button", { name: "See full price breakdown" }).click();
  await expect(customer.getByText(/3 stays.*4 nights/i).first()).toBeVisible();
  await expect(customer.getByText("Pichola Terrace Hotel", { exact: true }).first()).toBeVisible();
  await expect(customer.getByRole("heading", { name: "Each family's share", exact: true })).toBeVisible();
  await expect(customer.getByText(/₹3,600 per person/).first()).toBeVisible();
  await expect(customer.getByText("₹66,600", { exact: true })).toHaveCount(0);
  await expect(customer.getByText("Illustrative supplier", { exact: true })).toHaveCount(0);
  await customer.getByRole("radio", { name: /^Premium/ }).first().press("Space");
  await expect(customer.getByText("₹1,06,375", { exact: true }).first()).toBeVisible();
  await expect(customer.getByRole("heading", { name: "Each family's share", exact: true })).toHaveCount(0);
});

test("each hotel scopes its quote to its own rooms and keeps the child-bed choice", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary`);
  await page.getByRole("button", { name: "More for Ghatside Haveli", exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Edit stay", exact: true }).click();
  await expect(page.locator(".ms-req dd").filter({ hasText: /^1 room/ })).toBeVisible();
  await expect(page.getByText(/child 7 with extra bed/i)).toBeVisible();
  await page.getByRole("button", { name: "Rooms at this hotel", exact: true }).click();
  await expect(page.getByLabel("Room 1 type")).toHaveValue("Lake View Room");
  await page.getByRole("button", { name: /^Supplier pricing/ }).click();
  await page.getByRole("button", { name: "Enter supplier quote manually" }).click();
  const total = page.getByLabel("Total supplier cost for this stay");
  await expect(total).toBeVisible();
  await expect(page.getByText("1 room · 2 nights", { exact: true })).toBeVisible();
  await total.fill("13000");
  await page.getByRole("button", { name: "Use manual quote" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("tab", { name: "Costing" }).click();
  const hotelRow = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Edit costing for Ghatside Haveli" }) });
  await expect(hotelRow.getByText("₹13,000", { exact: true }).filter({ visible: true })).toBeVisible();
});
