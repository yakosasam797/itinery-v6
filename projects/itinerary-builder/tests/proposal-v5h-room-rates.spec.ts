import { expect, test } from "@playwright/test";

const costing = "/proposal.html?version=ai&proposal=v5g-across-rajasthan&section=Costing&journeyLayout=editable-worksheet";

test("shows rooming and saved charges inline, then returns focus to the hotel row", async ({ page }) => {
  await page.goto(costing);
  const sheet = page.getByRole("region", { name: "Proposal costing" });
  const opener = sheet.getByRole("button", { name: "Room rates for Samode Haveli", exact: true });
  await opener.click();
  const roomRates = page.getByRole("dialog", { name: "Room rates", exact: true });
  await expect(roomRates.getByRole("heading", { name: "Room rates", exact: true })).toBeVisible();
  await expect(page.locator(".costing-sheet")).toBeVisible();
  await expect(roomRates.getByText(/Samode Haveli ·/)).toHaveCount(0);
  await expect(page).toHaveURL(/section=Costing/);
  const supplier = roomRates.getByRole("region", { name: "Supplier cost", exact: true });
  await expect(supplier).toContainText("₹1,29,900");
  await expect(roomRates.getByText(/rate card/i)).toHaveCount(0);

  await roomRates.getByText("Saved supplier charge lines", { exact: true }).click();
  const chargeLines = supplier.locator("details[open] .pt-item-list").getByRole("listitem");
  expect(await chargeLines.count()).toBeGreaterThan(4);
  await roomRates.getByText(/^Rooms & travellers/).click();
  await expect(roomRates.getByRole("button", { name: "Edit room assignments" })).toBeVisible();
  await roomRates.getByRole("button", { name: "Edit room assignments" }).click();
  await expect(roomRates.getByRole("button", { name: "Save rooms" })).toBeVisible();
  await expect(chargeLines.first()).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await roomRates.getByRole("button", { name: "Cancel", exact: true }).click();
  await roomRates.getByText("Request quote", { exact: true }).click();
  const request = roomRates.getByRole("region", { name: "Quote request", exact: true });
  await expect(request).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(supplier).toBeVisible();

  await roomRates.getByRole("button", { name: "Close", exact: true }).click();
  await expect(roomRates).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(sheet.getByRole("row", { name: /^Samode Haveli/ })).toContainText("₹1,29,900");
  await expect(page.getByRole("radio", { name: "Standard", exact: true })).toBeChecked();
});

test("validates and saves supplier details with charge rates in the Premium option", async ({ page }) => {
  await page.goto(costing);
  await page.getByRole("radio", { name: "Premium", exact: true }).click();
  const opener = page.getByRole("button", { name: "Room rates for Rambagh Palace", exact: true });
  await opener.click();
  const roomRates = page.getByRole("dialog", { name: "Room rates", exact: true });
  const close = roomRates.getByRole("button", { name: "Close", exact: true });
  await roomRates.getByRole("button", { name: "Edit cost", exact: true }).click();
  const supplier = roomRates.getByRole("textbox", { name: /^Supplier/ }).first();
  await supplier.fill("Supplier draft");
  await roomRates.getByRole("radio", { name: "Customer price", exact: true }).click();
  const keepEditing = roomRates.getByRole("button", { name: "Keep editing", exact: true });
  await expect(keepEditing).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await keepEditing.click();
  await expect(supplier).toHaveValue("Supplier draft");

  await page.keyboard.press("Escape");
  await expect(keepEditing).toBeFocused();
  await roomRates.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(roomRates).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.getByRole("radio", { name: "Premium", exact: true })).toBeChecked();

  await opener.click();
  await roomRates.getByRole("button", { name: "Edit cost", exact: true }).click();
  await expect(supplier).not.toHaveValue("Supplier draft");
  await supplier.fill("Reservations desk");
  await roomRates.getByText("Quote details", { exact: true }).click();
  await roomRates.getByRole("textbox", { name: /^Quote reference/ }).fill("AGENCY-123");
  const charges = roomRates.getByRole("region", { name: "Calculate stay supplier cost" });
  const rate = charges.getByRole("spinbutton", { name: /^Rate for charge 1\b/ });
  const before = await rate.inputValue();
  await rate.fill("-1");
  const save = roomRates.getByRole("button", { name: "Save cost", exact: true });
  await save.click();
  await expect(roomRates.getByRole("alert").filter({ hasText: "Enter supplier rates of zero or more." }).first()).toBeVisible();
  await expect(rate).toBeFocused();
  await rate.fill(String(Number(before) + 100));
  await charges.getByRole("button", { name: "Add charge", exact: true }).click();
  const description = charges.getByRole("textbox", { name: /^Charge description/ });
  await expect(description).toBeFocused();
  await save.click();
  await expect(description).toBeFocused();
  await expect(charges.getByText("Enter a charge description.", { exact: true })).toBeVisible();
  await charges.getByRole("button", { name: /^Remove supplier charge/ }).click();
  await save.click();
  await expect(roomRates.getByRole("status").filter({ hasText: "Cost saved" })).toBeVisible();

  await close.click();
  await opener.click();
  const saved = roomRates.getByRole("region", { name: "Supplier cost", exact: true });
  await expect(saved).toContainText("Reservations desk");
  await expect(saved).toContainText("AGENCY-123");
  await roomRates.getByRole("radio", { name: "Customer price", exact: true }).click();
  await expect(roomRates.getByText("Selected supplier cost", { exact: true })).toBeVisible();
  await roomRates.getByRole("button", { name: "Customer breakdown", exact: true }).click();
  await expect(roomRates.getByRole("button", { name: "Save customer pricing", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page).toHaveURL(/section=Costing/);
  await close.click();
  await expect(roomRates).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("keeps rooming open after saving and confirms browser Back inside the modal", async ({ page }) => {
  await page.goto(costing.replace("section=Costing", "section=Overview"));
  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  await page.getByRole("button", { name: "Room rates for Clarks Safari Pushkar", exact: true }).click();
  const roomRates = page.getByRole("dialog", { name: "Room rates", exact: true });
  const rooming = roomRates.getByText(/^Rooms & travellers/);
  await rooming.click();
  await roomRates.getByRole("button", { name: "Edit room assignments" }).click();
  await roomRates.getByRole("button", { name: /^Room 01/ }).click();
  await roomRates.getByRole("combobox", { name: "Room type", exact: true }).click();
  await page.getByPlaceholder("Search or enter room type").fill("Family suite");
  await page.getByRole("button", { name: "Use room type “Family suite”", exact: true }).click();
  await roomRates.getByRole("button", { name: "Save rooms", exact: true }).click();
  await expect(roomRates.getByText(/^Room 01 · Family suite$/)).toBeVisible();
  await expect(rooming).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(1);

  await roomRates.getByRole("button", { name: /^(Enter|Edit) cost$/ }).click();
  await roomRates.getByRole("textbox", { name: /^Supplier/ }).first().fill("Unfinished supplier");
  await page.goBack();
  await expect(roomRates.getByText("Discard unsaved changes?", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await roomRates.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(roomRates).toHaveCount(0);
  await expect(page).toHaveURL(/section=Overview/);
});
