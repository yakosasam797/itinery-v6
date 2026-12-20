import { expect, test } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`V5 L edits room assignments in Hotel details at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 740 : 960 });
    await page.goto("/proposal.html?version=al&proposal=v5g-across-rajasthan&section=Itinerary");

    const accommodation = page.getByRole("table", { name: "Trip accommodation" });
    const openHotel = accommodation.getByRole("button", { name: "Edit accommodation for Samode Haveli", exact: true });
    await openHotel.click();

    const hotel = page.getByRole("dialog", { name: "Hotel details", exact: true });
    const toggle = hotel.getByRole("button", { name: "Edit room assignments", exact: true });
    const rooms = hotel.getByRole("region", { name: "Room assignments", exact: true });
    const save = hotel.getByRole("button", { name: "Save changes", exact: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(rooms).toHaveCount(0);
    await hotel.evaluate((dialog) => { dialog.dataset.roomAssignmentsTest = "original"; });
    const itineraryUrl = page.url();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toBeFocused();
    await expect(hotel).toHaveAttribute("data-room-assignments-test", "original");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page).toHaveURL(itineraryUrl);
    await expect(hotel.getByRole("heading", { name: "Samode Haveli", exact: true })).toBeVisible();
    await expect(save).toBeVisible();

    const roomType = rooms.getByRole("combobox", { name: "Room type", exact: true });
    const newType = (await roomType.innerText()).trim() === "Standard" ? "Deluxe" : "Standard";
    await roomType.click();
    await page.getByRole("option", { name: newType, exact: true }).click();
    await expect(rooms.getByLabel("Travellers", { exact: true })).toBeVisible();
    await rooms.getByRole("button", { name: "Bedding options", exact: true }).click();
    await expect(rooms.getByRole("group", { name: "Beds", exact: true })).toBeVisible();

    const total = hotel.getByRole("spinbutton", { name: "Total supplier cost for this stay", exact: true });
    await total.fill("16700");
    await toggle.click();
    await expect(rooms).toHaveCount(0);
    await expect(total).toHaveValue("16700");
    await toggle.click();
    await expect(roomType).toHaveText(newType);
    await save.click();
    await expect(hotel).toHaveCount(0);

    await openHotel.click();
    await expect(total).toHaveValue("16700");
    await toggle.click();
    await expect(roomType).toHaveText(newType);
  });
}
