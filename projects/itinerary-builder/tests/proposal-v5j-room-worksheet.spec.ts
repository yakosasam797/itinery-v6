import { expect, test } from "@playwright/test";

const costing = "/proposal.html?version=aj&proposal=v5g-across-rajasthan&section=Costing&journeyLayout=editable-worksheet";
const hotel = "Clarks Safari Pushkar";

test("keeps travellers and their saved rates together while editing rooms and costs", async ({ page }) => {
  await page.goto(costing);
  const opener = page.getByRole("button", { name: `Room rates for ${hotel}`, exact: true });
  await opener.click();
  const modal = page.getByRole("dialog", { name: "Room rates", exact: true });
  const table = modal.getByRole("table", { name: "Room rates worksheet" });
  const firstRoom = table.getByRole("row").filter({ hasText: "Room 01" });
  const secondRoom = table.getByRole("row").filter({ hasText: "Room 02" });
  await expect(firstRoom).toContainText("2 adults · 1 child age 4 without bed");
  await expect(firstRoom).toContainText("₹5,900");
  await expect(secondRoom).toContainText("₹7,400");

  const editRooms = modal.getByRole("button", { name: "Edit rooms", exact: true });
  const editCost = modal.getByRole("button", { name: "Edit cost", exact: true });
  await editCost.click();
  const rate = modal.getByRole("spinbutton", { name: /Room 01 · Standard/ });
  await expect(rate).toBeFocused();
  const priceRow = modal.locator(".q-costing-charge").filter({ has: page.getByRole("spinbutton", { name: /Room 01 · Standard/ }) });
  await expect(priceRow).toContainText("2 adults · 1 child age 4 without bed");
  await rate.fill("0");
  await editRooms.click();
  await expect(modal.getByText("Discard unsaved changes?", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await modal.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(rate).toHaveValue("0");
  await modal.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(editCost).toBeFocused();
  await expect(firstRoom).toContainText("₹0");
  await expect(secondRoom).toContainText("₹7,400");
  await expect(modal.getByRole("region", { name: "Supplier cost", exact: true })).toContainText("₹7,850");

  await editRooms.click();
  const rooming = modal.getByRole("region", { name: "Edit room assignments" });
  await expect(rooming.getByRole("button", { name: /^Room 01/ })).toContainText("₹0");
  await expect(rooming.getByRole("combobox", { name: "Room type", exact: true })).toBeVisible();
  await rooming.getByRole("combobox", { name: "Room type", exact: true }).click();
  await page.getByPlaceholder("Search or enter room type").fill("Family suite");
  await page.getByRole("button", { name: "Use room type “Family suite”", exact: true }).click();
  await rooming.getByRole("button", { name: "Save rooms", exact: true }).click();
  await expect(firstRoom).toContainText("Family suite");
  await expect(firstRoom).toContainText("No separate room rate");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await modal.getByRole("button", { name: "Close", exact: true }).click();
  await expect(opener).toBeFocused();
});

test("keeps once-per-stay rates and all-in quotes distinct", async ({ page }) => {
  await page.goto(costing);
  await page.getByRole("button", { name: `Room rates for ${hotel}`, exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Room rates", exact: true });
  const table = modal.getByRole("table", { name: "Room rates worksheet" });
  const firstRoom = table.getByRole("row").filter({ hasText: "Room 01" });
  const editCost = modal.getByRole("button", { name: "Edit cost", exact: true });
  const save = modal.getByRole("button", { name: "Save cost", exact: true });
  await editCost.click();
  const details = modal.getByText("Quote details", { exact: true });
  const currency = modal.getByRole("textbox", { name: "Currency code", exact: true });
  await expect(currency).toBeHidden();
  await expect(modal.getByRole("textbox", { name: /^Supplier/ }).first()).toBeHidden();
  await details.click();
  await currency.fill("IN");
  await details.click();
  await save.click();
  await expect(currency).toBeFocused();
  await expect(modal.getByText("Enter a three-letter code.", { exact: true })).toBeVisible();
  await currency.fill("INR");
  await details.click();
  await modal.getByRole("button", { name: "Edit supplier charge 1", exact: true }).click();
  await modal.getByRole("combobox", { name: "Basis for charge 1", exact: true }).click();
  await page.getByRole("option", { name: "Once per stay", exact: true }).click();
  await save.click();
  await expect(firstRoom).toContainText("Once per stay");
  await modal.getByText("Other supplier charges", { exact: true }).click();
  await expect(modal.getByText(/Child age 14/).first()).toBeVisible();

  await editCost.click();
  await modal.getByRole("radio", { name: "All-in total", exact: true }).click();
  await modal.getByRole("spinbutton", { name: "Supplier cost for this stay", exact: true }).fill("12000");
  await save.click();
  await expect(modal.getByText("All-in total for this stay", { exact: true })).toBeVisible();
  await expect(modal.getByRole("region", { name: "Supplier cost", exact: true })).toContainText("₹12,000");
  await expect(firstRoom).toContainText("Included in all-in total");
  await expect(table.getByText("₹12,000")).toHaveCount(0);

  await editCost.click();
  await modal.getByRole("radio", { name: "Room rates", exact: true }).click();
  await expect(modal.getByRole("spinbutton", { name: /Room 01 · Standard/ })).toHaveValue("");
});
