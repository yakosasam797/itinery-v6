import { expect, test } from "@playwright/test";

const costing = "/proposal.html?version=ac&proposal=v4r-rajasthan&section=Costing";

test("room types and bedding can be changed from Costing in a copied option", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(costing);
  const editor = page.locator("#proposal-service-costing");
  await page.getByRole("button", { name: "Enter cost for Samode Haveli", exact: true }).click();
  await editor.getByRole("spinbutton", { name: "Supplier cost for this stay", exact: true }).fill("90000");
  await editor.getByRole("button", { name: "Save quote", exact: true }).click();
  await editor.getByRole("button", { name: "Close editor", exact: true }).click();
  await page.getByRole("button", { name: "Manage options", exact: true }).click();
  const manager = page.getByRole("dialog", { name: "Manage options" });
  await manager.getByRole("button", { name: "Add option", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add option" });
  await add.getByRole("textbox", { name: "New option name", exact: true }).fill("Family rooms");
  await add.getByRole("button", { name: "Add option", exact: true }).click();
  await manager.getByRole("button", { name: "Done", exact: true }).click();

  const options = page.getByRole("group", { name: "Proposal options", exact: true });
  await expect(options.getByRole("button", { name: "Family rooms", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "View supplier details for Samode Haveli", exact: true }).click();
  await editor.getByText(/^Rooms & travellers · 4 rooms here · 10 travellers$/).click();
  await expect(editor.getByText("Trip room request · 4 rooms", { exact: true })).toBeVisible();
  await expect(editor.getByText(/2 children ages 13 and 14 with their own beds/)).toBeVisible();
  await expect(editor.getByText(/Confirm the hotel’s policy and guardian arrangements/)).toBeVisible();
  await editor.getByRole("button", { name: "Edit room assignments" }).click();
  await expect(editor.getByRole("button", { name: /^Room 01 · Standard/ })).toBeVisible();
  await editor.getByRole("button", { name: /^Room 02 · Deluxe/ }).click();
  await editor.getByRole("combobox", { name: "Room type", exact: true }).click();
  await page.getByPlaceholder("Search or enter room type").fill("Family suite");
  await page.getByRole("button", { name: "Use room type “Family suite”", exact: true }).click();
  await editor.getByRole("combobox", { name: "Child · 14 bed", exact: true }).click();
  await page.getByRole("option", { name: "Shares an existing bed", exact: true }).click();
  await editor.getByRole("button", { name: "Save rooms", exact: true }).click();

  await editor.getByRole("button", { name: "Enter supplier quote", exact: true }).click();
  await editor.getByRole("radio", { name: "Room rates", exact: true }).click();
  await expect(editor.getByRole("spinbutton", { name: /Rate for charge \d+ · Room 02 · Family suite$/ })).toBeVisible();
  await editor.getByText("Extra beds and child rates", { exact: true }).click();
  await expect(editor.getByRole("spinbutton", { name: /Rate for charge \d+ · Room 02 · Child age 14 · (sharing a bed|without bed)$/ })).toBeVisible();
  await editor.getByRole("button", { name: "Close editor", exact: true }).click();
  await expect(page.getByRole("button", { name: "Enter cost for Samode Haveli", exact: true })).toBeVisible();

  await options.getByRole("button", { name: /^Comfort/ }).click();
  await expect(page.getByRole("button", { name: "Edit cost for Samode Haveli", exact: true })).toBeVisible();
  await options.getByRole("button", { name: "Premium", exact: true }).click();
  await expect(page.getByRole("button", { name: "Enter cost for Rambagh Palace", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /cost for Samode Haveli$/ })).toHaveCount(0);
});

test("Costing tells staff which same-night hotel holds the other family", async ({ page }) => {
  await page.goto(costing);
  await page.getByRole("button", { name: "View supplier details for Clarks Safari Pushkar", exact: true }).click();
  const editor = page.locator("#proposal-service-costing");
  await editor.getByText(/^Rooms & travellers · 2 rooms here · 5 travellers$/).click();
  await editor.getByRole("button", { name: "Edit room assignments" }).click();
  await expect(editor.getByText("Other stays on these dates · Pushkar Ghat Haveli", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: /^Room 02 · Deluxe/ }).click();
  await editor.getByRole("combobox", { name: "Travellers", exact: true }).click();
  await expect(page.getByRole("option", { name: /Child · 14/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /Child · 7/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Close editor", exact: true }).click();
  await page.getByRole("button", { name: "View supplier details for Pushkar Ghat Haveli", exact: true }).click();
  await editor.getByText(/^Rooms & travellers · 2 rooms here · 5 travellers$/).click();
  await expect(editor.getByText(/^Room 04 · /)).toBeVisible();
  await expect(editor.getByText(/child age 7 with extra bed · 1 infant age 1 sharing a bed/)).toBeVisible();
});

test("a family freed from one hotel can be placed at a second hotel from the same Costing row", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(costing);
  await page.getByRole("button", { name: "View supplier details for Samode Haveli", exact: true }).click();
  const editor = page.locator("#proposal-service-costing");
  await editor.getByText(/^Rooms & travellers · 4 rooms here · 10 travellers$/).click();
  await editor.getByRole("button", { name: "Edit room assignments" }).click();
  for (const number of ["03", "04"]) {
    await editor.getByRole("button", { name: new RegExp(`^Room ${number} · `) }).click();
    await editor.getByRole("button", { name: `Remove room ${number}`, exact: true }).click();
  }
  await editor.getByRole("button", { name: "Save rooms", exact: true }).click();

  await editor.getByText(/^Rooms & travellers · 2 rooms here · 5 travellers$/).click();
  await editor.getByRole("button", { name: "Add another hotel", exact: true }).click();
  await page.getByPlaceholder("Search hotels by name or area").fill("Rambagh Palace");
  await page.getByRole("button", { name: /Rambagh Palace/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Rooms at this hotel", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Arjun's family", exact: true })).toBeVisible();
  await expect(page.getByText(/5 travellers.*another hotel/i)).toBeVisible();
  const save = page.getByRole("button", { name: "Add and open Costing", exact: true });
  await expect(save).toBeDisabled();
  for (const [index, roomType] of ["Deluxe", "Palace room"].entries()) {
    await page.getByRole("button", { name: new RegExp(`^Room 0${index + 3} · Choose room type`) }).click();
    await page.getByRole("combobox", { name: "Room type", exact: true }).click();
    await page.getByRole("option", { name: roomType, exact: true }).click();
  }
  await save.click();
  await expect(editor.getByRole("heading", { name: "Rambagh Palace", exact: true })).toBeVisible();
  await expect(editor.getByText(/^Rooms & travellers · 2 rooms here · 5 travellers$/)).toBeVisible();
});
