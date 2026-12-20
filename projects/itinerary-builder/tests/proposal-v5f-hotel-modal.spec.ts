import { expect, test } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`Add hotel keeps room assignments in the same dialog at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    page.setDefaultTimeout(12_000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/proposal.html?version=ag&proposal=v4t-rajasthan&section=Itinerary");

    const accommodation = page.getByRole("region", { name: "Accommodation", exact: true });
    const existing = accommodation.getByRole("row", { name: "Samode Haveli" });
    await existing.getByRole("button", { name: /Actions/ }).click();
    await page.getByRole("menuitem", { name: "Remove accommodation", exact: true }).click();
    await page.getByRole("alertdialog", { name: "Remove Samode Haveli?" }).getByRole("button", { name: "Remove service" }).click();
    await expect(existing).toHaveCount(0);

    const add = accommodation.getByRole("button", { name: "Add accommodation", exact: true }).and(page.locator("[aria-haspopup='menu']"));
    const selectJaipur = async () => {
      await add.click();
      await page.getByRole("menuitem", { name: /Jaipur/ }).click();
    };
    await selectJaipur();
    const picker = page.getByRole("dialog", { name: "Add hotel", exact: true });
    const search = picker.getByRole("searchbox", { name: "Search hotels by name or area" });
    await expect(search).toBeFocused();
    await expect(page.locator(".jb-main .lb-panel")).toHaveCount(0);
    await search.fill("New Jaipur Hotel");
    await picker.getByRole("button", { name: "Add manually", exact: true }).click();

    const manual = page.getByRole("dialog", { name: "Add a hotel manually" });
    await expect(manual.getByRole("textbox", { name: "Hotel name" })).toHaveValue("New Jaipur Hotel");
    await manual.getByRole("button", { name: "Back to search" }).click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("New Jaipur Hotel");
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await search.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect(add).toBeFocused();

    await selectJaipur();
    await search.fill("Pink Courtyard");
    const pinkCourtyard = picker.getByRole("button", { name: /Pink Courtyard Haveli/ });
    const next = picker.getByRole("button", { name: "Next", exact: true });
    await pinkCourtyard.click();
    await expect(next).toBeEnabled();
    await search.fill("Pink");
    await expect(pinkCourtyard).toHaveAttribute("aria-pressed", "true");
    await expect(next).toBeEnabled();
    await search.fill("No hotel matches this search");
    await expect(pinkCourtyard).toHaveCount(0);
    await expect(next).toBeDisabled();
    await search.fill("Pink Courtyard");
    await pinkCourtyard.click();
    await next.click();
    const details = page.getByRole("dialog", { name: "Hotel details" });
    await expect(details.getByRole("heading", { name: "Pink Courtyard Haveli" })).toBeVisible();
    await expect(details.getByRole("region", { name: "Stay dates" })).toBeVisible();
    await expect(details.getByRole("textbox", { name: "Check-in" })).toBeFocused();
    const editRooms = details.getByRole("button", { name: "Edit room assignments" });
    await expect(editRooms).toBeVisible();
    await expect.poll(() => details.locator("img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect.poll(() => details.locator(".pt-modal__body").evaluate((body) => body.scrollHeight - body.clientHeight)).toBeLessThanOrEqual(1);
    await expect(page.locator(".jb-main .lb-panel")).toHaveCount(0);
    await details.getByRole("combobox", { name: "Room type for all rooms" }).click();
    await page.getByRole("option").first().click();
    await details.getByRole("radio", { name: "Half board", exact: true }).click();
    await details.getByRole("button", { name: "Notes", exact: true }).click();
    const note = details.getByRole("textbox", { name: "Note" });
    await note.fill("Keep the rooms close together.");
    const checkIn = await details.getByRole("textbox", { name: "Check-in" }).inputValue();
    const originalUrl = page.url();
    // The dialog must stay mounted so its focus trap and the worksheet behind it stay in place.
    await details.evaluate((dialog) => { dialog.dataset.hotelDialog = "original"; });

    await editRooms.click();
    const assignments = page.getByRole("dialog", { name: "Room assignments", exact: true });
    await expect(assignments).toHaveAttribute("data-hotel-dialog", "original");
    await expect(assignments.getByText("Pink Courtyard Haveli", { exact: true })).toBeVisible();
    await expect(assignments.getByRole("region", { name: "Room assignments" })).toBeFocused();
    await expect(page).toHaveURL(originalUrl);
    await assignments.getByRole("button", { name: /^Room 01/ }).click();
    await assignments.getByRole("combobox", { name: "Room type", exact: true }).click();
    await page.getByPlaceholder("Search or enter room type").fill("Courtyard Family Suite");
    await page.getByRole("button", { name: /Use room type.*Courtyard Family Suite/ }).click();
    const bedding = assignments.getByRole("button", { name: "Bedding", exact: true });
    const adultBed = assignments.getByRole("combobox", { name: /^Adult .* bed$/ }).first();
    await expect(bedding).toHaveAttribute("aria-expanded", "false");
    await expect(adultBed).toHaveCount(0);
    await bedding.click();
    await adultBed.click();
    await page.getByRole("option", { name: "Extra bed", exact: true }).click();
    await bedding.click();
    await expect(adultBed).toHaveCount(0);
    const done = assignments.getByRole("button", { name: "Done", exact: true });
    await expect(done).toBeInViewport();
    await done.click();
    await expect(details).toHaveAttribute("data-hotel-dialog", "original");
    await expect(editRooms).toBeFocused();
    await expect(details.getByRole("textbox", { name: "Check-in" })).toHaveValue(checkIn);
    await expect(details.getByRole("radio", { name: "Half board", exact: true })).toBeChecked();
    await expect(note).toHaveValue("Keep the rooms close together.");
    await editRooms.click();
    await assignments.getByRole("button", { name: /^Room 01.*Courtyard Family Suite/ }).click();
    await bedding.click();
    await expect(adultBed).toHaveText("Extra bed");
    await done.click();
    await expect(editRooms).toBeFocused();

    await details.getByRole("button", { name: "Add hotel", exact: true }).click();
    await expect(details).toHaveCount(0);
    const added = accommodation.getByRole("button", { name: "Change accommodation for Pink Courtyard Haveli" });
    await expect(added).toBeFocused();
    await expect(accommodation.getByRole("row", { name: /Pink Courtyard Haveli/ })).toContainText("Courtyard Family Suite");
  });
}
