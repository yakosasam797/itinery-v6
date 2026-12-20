import { expect, test, type Page } from "@playwright/test";

const costing = "/proposal.html?version=ak&proposal=v5g-across-rajasthan&section=Costing&journeyLayout=editable-worksheet";

async function openRoomRates(page: Page, hotel = "Clarks Safari Pushkar") {
  await page.goto(costing);
  const opener = page.getByRole("button", { name: `Room rates for ${hotel}`, exact: true });
  await opener.click();
  return { opener, dialog: page.getByRole("dialog", { name: "Room rates", exact: true }) };
}

test("the desktop place panel collapses the sidebar and respects manual changes", async ({ page }) => {
  await page.goto(costing.replace("section=Costing", "section=Itinerary"));
  const shell = page.locator(".pt-shell");
  const itinerary = page.getByRole("region", { name: "Day-by-day itinerary" });
  const place = "Hawa Mahal and Bapu Bazaar";
  const placePanel = page.getByRole("complementary", { name: "Place", exact: true });
  const placeRow = itinerary.getByRole("listitem", { name: place, exact: true });
  const placePhoto = placeRow.locator(".mt-media");
  const placeName = placeRow.getByRole("button", { name: `${place}. Rename`, exact: true });
  const expandSidebar = page.getByRole("button", { name: "Expand sidebar", exact: true });
  const collapseSidebar = page.getByRole("button", { name: "Collapse sidebar", exact: true });
  const closePlace = async () => {
    await placePanel.getByRole("button", { name: "Close", exact: true }).click();
    await expect(placePanel).toHaveCount(0);
    await expect(placeName).toBeFocused();
  };

  await expect(shell).toHaveAttribute("data-sidebar", "expanded");
  await itinerary.getByRole("button", { name: /Day 01.*First light in the Pink City/ }).click();
  await placePhoto.click();
  await expect(placePanel.getByRole("heading", { name: place, exact: true })).toBeVisible();
  await expect(shell).toHaveAttribute("data-sidebar", "collapsed");
  await expandSidebar.click();
  await expect(shell).toHaveAttribute("data-sidebar", "expanded");
  await expect(placePanel).toBeVisible();
  await closePlace();

  await expect(shell).toHaveAttribute("data-sidebar", "expanded");
  await placePhoto.click();
  await expect(shell).toHaveAttribute("data-sidebar", "collapsed");
  await expandSidebar.click();
  await collapseSidebar.click();
  await expect(placePanel).toBeVisible();
  await closePlace();
  await expect(shell).toHaveAttribute("data-sidebar", "collapsed");
});

test("edits transport rates in one modal over the selected worksheet", async ({ page }) => {
  await page.goto(costing);
  const transport = page.getByRole("tab", { name: "Transportation", exact: true });
  await transport.click();
  const opener = page.getByRole("button", { name: "Cost details for Jaipur airport pickup", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Transport rates", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Jaipur airport pickup");
  await expect(page.locator(".costing-sheet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to costing sheet", exact: true, includeHidden: true })).toHaveCount(0);
  const fare = dialog.getByRole("spinbutton", { name: "Fare per vehicle", exact: true });
  await expect(dialog.getByRole("radio", { name: "Rates", exact: true })).toBeChecked();
  await expect(dialog.getByRole("button", { name: "Edit cost", exact: true })).toHaveCount(0);
  await expect(fare).toBeEditable();
  expect((await fare.boundingBox())?.width).toBeLessThanOrEqual(192);
  await expect(dialog.getByRole("textbox", { name: "Currency code", exact: true })).toBeHidden();
  await fare.fill("2000");
  await dialog.getByRole("button", { name: "Request quote", exact: true }).click();
  const request = dialog.getByRole("region", { name: "Quote request", exact: true });
  await expect(request).toBeVisible();
  await expect(fare).toBeVisible();
  await request.getByRole("button", { name: "Close quote request", exact: true }).click();
  await expect(fare).toHaveValue("2000");
  await fare.press("Escape");
  await expect(dialog.getByRole("alert")).toContainText("Discard unsaved changes?");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(fare).toHaveValue("2000");
  await expect(fare).toBeFocused();
  await dialog.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(dialog).toContainText("4,400");
  await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
  await expect(dialog.getByRole("region", { name: "Selling lines for Jaipur airport pickup", exact: true })).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Service", exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Set markup", exact: true }).click();
  const markup = dialog.getByRole("form", { name: "Set markup", exact: true });
  await expect(markup.getByRole("radio", { name: "Percent", exact: true })).toBeChecked();
  await expect(markup.getByRole("radio", { name: "Amount", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await markup.getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(transport).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("row").filter({ hasText: "Jaipur airport pickup" })).toContainText("4,400");
});

test("Activities, Optional costs and All services open the same compact rate editor", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(costing);
  for (const [category, service] of [
    ["Activities", "Amber Fort"], ["Optional costs", "Sunset boat ride on Lake Pichola"], ["All services", "Jantar Mantar"],
  ]) {
    const tab = page.getByRole("tab", { name: category, exact: true });
    await tab.click();
    const rate = page.getByRole("button", { name: `Edit rate for ${service}`, exact: true });
    await rate.click();
    const dialog = page.getByRole("dialog", { name: "Activity rates", exact: true });
    await expect(dialog).toContainText(service);
    await expect(dialog.getByRole("radio", { name: "Rates", exact: true })).toBeChecked();
    const amount = dialog.getByRole("spinbutton", { name: "Supplier cost", exact: true });
    await expect(amount).toBeEditable();
    expect((await amount.boundingBox())?.width).toBeLessThanOrEqual(192);
    await expect(dialog.getByRole("textbox", { name: "Currency code", exact: true })).toBeHidden();
    await dialog.getByText("Quote details", { exact: true }).click();
    await expect(dialog.getByRole("textbox", { name: "Currency code", exact: true })).toHaveValue("INR");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rate).toBeFocused();
    await expect(tab).toHaveAttribute("aria-selected", "true");
  }
});

test("a new activity keeps its per-guest rate when saved from the direct editor", async ({ page }) => {
  await page.goto(costing.replace("section=Costing", "section=Itinerary"));
  const itinerary = page.getByRole("region", { name: "Day-by-day itinerary" });
  await itinerary.getByRole("button", { name: /Day 01.*First light in the Pink City/ }).click();
  await itinerary.getByRole("button", { name: "Add activity", exact: true }).click();
  await page.getByRole("dialog", { name: "Add an activity", exact: true }).getByRole("button", { name: "Add manually", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Add an activity yourself", exact: true });
  await create.getByRole("textbox", { name: "Name", exact: true }).fill("Evening storytelling walk");
  await create.getByRole("button", { name: "Add to Day 1", exact: true }).click();
  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  await page.getByRole("tab", { name: "Activities", exact: true }).click();
  await page.getByRole("button", { name: "Enter rate for Evening storytelling walk", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Activity rates", exact: true });
  const guestRate = dialog.getByRole("spinbutton", { name: "Supplier rate per guest", exact: true });
  await guestRate.fill("325");
  await dialog.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("Cost saved");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "Evening storytelling walk" });
  await expect(row).toContainText("2,925");
  await expect(row).toContainText("per guest");
  await row.getByRole("button", { name: "Edit rate for Evening storytelling walk", exact: true }).click();
  await expect(guestRate).toHaveValue("325");
});

test("shows traveller ages and bedding on separate family rows in the overview", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(costing.replace("section=Costing", "section=Overview"));
  const families = page.getByRole("region", { name: "Families", exact: true });
  await expect(families).toBeVisible({ timeout: 15_000 });
  const maya = families.getByRole("list", { name: "Travellers in Maya's family", exact: true });
  const arjun = families.getByRole("list", { name: "Travellers in Arjun's family", exact: true });
  await expect(maya.getByRole("listitem")).toHaveCount(3);
  await expect(maya.getByRole("listitem").filter({ hasText: "1 child age 4" })).toContainText("without bed");
  await expect(maya.getByRole("listitem").filter({ hasText: "2 children ages 13 and 14" })).toContainText("with their own beds");
  await expect(arjun.getByRole("listitem").filter({ hasText: "1 infant age 1" })).toContainText("sharing a bed");
  await expect(families.getByText("2 rooms", { exact: true })).toHaveCount(2);
  expect(await families.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});

test("edits and saves rates and assignments in one dialog", async ({ page }) => {
  const { opener, dialog } = await openRoomRates(page);
  const firstRate = dialog.getByRole("spinbutton", { name: /Room 01.*Standard/ });
  const rooms = dialog.getByRole("radio", { name: "Rooms", exact: true });
  await expect(dialog.getByRole("radio", { name: "Rates", exact: true })).toBeChecked();
  await expect(firstRate).toBeEditable();
  await expect(firstRate).toHaveValue("5900");
  await expect(dialog.getByRole("button", { name: /^(Edit cost|Edit rooms)$/ })).toHaveCount(0);
  expect((await firstRate.boundingBox())?.width).toBeLessThanOrEqual(192);

  await firstRate.fill("0");
  await rooms.click();
  await expect(dialog.getByText("Discard unsaved changes?", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(firstRate).toHaveValue("0");
  await dialog.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("Cost saved");
  await expect(firstRate).toHaveValue("0");

  await rooms.click();
  const firstRoom = dialog.getByRole("group", { name: "Room 01", exact: true });
  const secondRoom = dialog.getByRole("group", { name: "Room 02", exact: true });
  await expect(firstRoom).toContainText("₹0");
  await expect(secondRoom.getByRole("combobox", { name: "Room type", exact: true })).toBeVisible();
  await expect(firstRoom.getByRole("combobox", { name: "Travellers", exact: true })).toBeVisible();
  await expect(firstRoom.getByRole("combobox", { name: "Adult 1 bed", exact: true })).toBeHidden();
  await firstRoom.getByRole("button", { name: "Bedding options", exact: true }).click();
  await expect(firstRoom.getByRole("combobox", { name: "Adult 1 bed", exact: true })).toBeVisible();
  await firstRoom.getByRole("combobox", { name: "Room type", exact: true }).click();
  await page.getByPlaceholder("Search or enter room type").fill("Family suite");
  await page.getByRole("button", { name: /Use room type.*Family suite/ }).click();
  await dialog.getByRole("button", { name: "Save rooms", exact: true }).click();
  await expect(rooms).toBeChecked();
  await dialog.getByRole("radio", { name: "Rates", exact: true }).click();
  const updatedRate = dialog.getByRole("spinbutton", { name: /Room 01.*Family suite/ });
  await expect(updatedRate).toBeEditable();
  await expect(updatedRate).toHaveValue("");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(opener).toBeFocused();
});

test("requires a rate for every room and starts fresh after saving an all-in quote", async ({ page }) => {
  const { dialog } = await openRoomRates(page);
  const firstRate = dialog.getByRole("spinbutton", { name: /Room 01.*Standard/ });
  const save = dialog.getByRole("button", { name: "Save cost", exact: true });
  await dialog.getByRole("button", { name: "Edit supplier charge 1", exact: true }).click();
  await expect(dialog.getByRole("combobox", { name: "Basis for charge 1", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Remove supplier charge 1", exact: true })).toHaveCount(0);
  await firstRate.fill("");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText(/required room|rate for each assigned room/);
  await expect(firstRate).toBeFocused();
  await expect(dialog.getByText("Cost saved", { exact: true })).toBeHidden();

  await firstRate.fill("5900");
  await dialog.getByRole("radio", { name: "All-in total", exact: true }).click();
  await dialog.getByRole("spinbutton", { name: "Supplier cost for this stay", exact: true }).fill("12000");
  await save.click();
  await expect(dialog.getByText("Cost saved", { exact: true })).toBeVisible();
  await dialog.getByRole("radio", { name: "Room rates", exact: true }).click();
  await expect(firstRate).toHaveValue("");
  await expect(dialog.getByRole("spinbutton", { name: /Room 02.*Deluxe/ })).toHaveValue("");
});

test("keeps room assignment actions in the modal footer on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 670 });
  const { dialog } = await openRoomRates(page, "Samode Haveli");
  await dialog.getByRole("radio", { name: "Rooms", exact: true }).click();
  const footer = dialog.locator(".pt-overlay-foot");
  const body = dialog.locator(".pt-modal__body");
  const save = footer.getByRole("button", { name: "Save rooms", exact: true });
  await expect(save).toBeVisible();
  await expect(body.getByRole("button", { name: "Save rooms", exact: true })).toHaveCount(0);
  const footerBefore = await footer.boundingBox();
  expect(await body.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  })).toBeGreaterThan(0);
  expect((await footer.boundingBox())?.y).toBe(footerBefore?.y);
  await footer.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog.getByRole("radio", { name: "Rates", exact: true })).toBeChecked();
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

test("uses the room family heading for matching travellers and distinguishes shared rooms", async ({ page }) => {
  const { dialog } = await openRoomRates(page, "Samode Haveli");
  await dialog.getByRole("radio", { name: "Rooms", exact: true }).click();
  const room = dialog.getByRole("group", { name: "Room 01", exact: true });
  await expect(dialog.getByRole("heading", { name: "Maya's family", exact: true })).toBeVisible();
  const adult = room.getByRole("button", { name: "Remove Adult 1", exact: true });
  await expect(adult).toBeVisible();
  await expect(room.getByRole("button", { name: "Remove Adult 2", exact: true })).toBeVisible();
  await expect(room.getByRole("button", { name: /Remove Adult.*Maya/ })).toHaveCount(0);

  await adult.press("Enter");
  await room.getByRole("button", { name: /Remove Child.*4/ }).press("Enter");
  const travellers = room.getByRole("combobox", { name: "Travellers", exact: true });
  await travellers.click();
  const list = page.getByRole("listbox", { name: "Travellers", exact: true });
  const arjun = list.getByRole("group", { name: /Arjun.*family/ });
  await arjun.getByRole("option", { name: "Adult 2", exact: true }).click();
  if (await list.isVisible()) await page.keyboard.press("Escape");
  await expect(dialog.getByRole("heading", { name: "Shared rooms", exact: true })).toBeVisible();
  await expect(room.getByRole("button", { name: "Remove Adult 2 · Maya's family", exact: true })).toBeVisible();
  await room.getByRole("button", { name: "Remove Adult 2 · Arjun's family", exact: true }).press("Enter");
  await expect(room.getByRole("button", { name: "Remove Adult 2", exact: true })).toBeVisible();
  await expect(travellers).toBeFocused();
});

test("opens compact selling amounts directly on desktop and at phone widths", async ({ page }) => {
  const { dialog } = await openRoomRates(page);
  await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Clarks Safari Pushkar", exact: true })).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Service", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("radio", { name: "Package total", exact: true })).toHaveCount(0);
  const firstCharge = dialog.getByRole("group", { name: "Charge 1", exact: true });
  const amount = firstCharge.getByRole("textbox", { name: "Selling amount before tax", exact: true });
  const description = firstCharge.getByRole("textbox", { name: "Description on proposal", exact: true });
  await expect(amount).toBeEditable();
  await expect(description).toHaveValue(/Room 01/);
  await expect(dialog.getByText(/Clearing the selection restores/)).toHaveCount(0);
  expect((await amount.boundingBox())?.width).toBeLessThanOrEqual(192);
  expect((await description.boundingBox())?.width).toBeLessThanOrEqual(320);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(amount).toBeEditable();
  const phoneAmount = await amount.boundingBox();
  expect(phoneAmount?.width).toBeLessThanOrEqual(192);
  expect((phoneAmount?.x ?? 0) + (phoneAmount?.width ?? 0)).toBeLessThanOrEqual(390);

  const savePricing = dialog.getByRole("button", { name: "Save customer pricing", exact: true });
  const footerBeforeScroll = await savePricing.boundingBox();
  const body = dialog.locator(".pt-modal__body");
  expect(await body.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  })).toBeGreaterThan(0);
  const footerAfterScroll = await savePricing.boundingBox();
  expect(footerAfterScroll?.y).toBe(footerBeforeScroll?.y);
  await body.evaluate((element) => { element.scrollTop = 0; });

  await dialog.getByRole("button", { name: "Set markup", exact: true }).click();
  await expect(dialog.getByRole("spinbutton", { name: "Markup on supplier cost", exact: true })).toBeEditable();
  await expect(firstCharge).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

test("opens the quote request above Rates and shows extras directly", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text: string) => sessionStorage.setItem("test-quote-copy", text) },
  }));
  const { dialog } = await openRoomRates(page);
  const extras = dialog.getByRole("region", { name: "Extra beds and child rates", exact: true });
  await expect(extras.getByRole("spinbutton").first()).toBeEditable();
  await expect(extras.locator("summary")).toHaveCount(0);
  const addBreakfast = dialog.getByRole("button", { name: "Add breakfast supplement", exact: true });
  const addCharge = dialog.getByRole("button", { name: "Add charge", exact: true });
  await expect(addBreakfast).toHaveClass(/\bpt-button--secondary\b/);
  await expect(addCharge).toHaveClass(/\bpt-button--secondary\b/);

  const request = dialog.getByRole("button", { name: "Request quote", exact: true });
  const panel = dialog.getByRole("region", { name: "Quote request", exact: true });
  await expect(request).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();
  await request.click();
  await expect(request).toHaveAttribute("aria-expanded", "true");
  await expect(panel.getByRole("heading")).toHaveText("Request quote");
  await expect(panel.getByRole("textbox")).toHaveCount(0);
  const message = panel.getByRole("document", { name: "Vendor request", exact: true });
  await expect(message).toContainText("Clarks Safari Pushkar");
  await panel.getByRole("button", { name: "Copy request", exact: true }).click();
  await expect(panel.getByRole("status")).toHaveText("Request copied.");
  expect(await page.evaluate(() => sessionStorage.getItem("test-quote-copy"))).toBe(await message.textContent());
  await expect(dialog.getByRole("spinbutton", { name: /Room 01.*Standard/ })).toHaveValue("5900");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await panel.getByRole("button", { name: "Close quote request", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect(request).toBeFocused();
});

test("groups charge travellers by family on one line each", async ({ page }) => {
  await page.goto(costing);
  await page.getByRole("button", { name: "Room rates for Samode Haveli", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Room rates", exact: true });
  await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
  const firstCharge = dialog.getByRole("group", { name: "Charge 1", exact: true });
  const travellers = firstCharge.getByRole("combobox", { name: "Travellers sharing this charge", exact: true });
  await travellers.click();
  const list = page.getByRole("listbox", { name: "Travellers sharing this charge", exact: true });
  await expect(list.getByRole("group", { name: /Maya.*family/ })).toBeVisible();
  const arjun = list.getByRole("group", { name: /Arjun.*family/ });
  const child = arjun.getByRole("option", { name: /Child · 7/, exact: false });
  await expect(child).toHaveText("Child · 7");
  await page.getByRole("combobox", { name: "Search travellers", exact: true }).fill("Arjun");
  await expect(list.getByRole("group")).toHaveCount(1);
  await child.click();
  await expect(child).toHaveAttribute("aria-selected", "true");
  await child.click();

  const arjunAdult = arjun.getByRole("option", { name: "Adult 2", exact: true });
  await arjunAdult.click();
  await page.keyboard.press("Escape");
  await expect(firstCharge.getByRole("button", { name: "Remove Adult 2 · Maya's family", exact: true })).toBeVisible();
  const removeArjunAdult = firstCharge.getByRole("button", { name: "Remove Adult 2 · Arjun's family", exact: true });
  await expect(removeArjunAdult).toBeVisible();
  await removeArjunAdult.press("Enter");
  await travellers.click();
  await expect(list.getByRole("group", { name: /Maya.*family/ }).getByRole("option", { name: "Adult 2", exact: true }))
    .toHaveAttribute("aria-selected", "true");
  await expect(arjunAdult).toHaveAttribute("aria-selected", "false");
});

test("saves percent and fixed markup above the hotel's selling lines", async ({ page }) => {
  const { opener, dialog } = await openRoomRates(page);
  await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
  const lines = dialog.locator('section[aria-label="Selling lines for Clarks Safari Pushkar"]');
  const amount = lines.getByRole("textbox", { name: "Selling amount before tax", exact: true }).first();
  const originalAmount = await amount.inputValue();
  const openMarkup = dialog.getByRole("button", { name: "Set markup", exact: true });
  const markup = dialog.getByRole("form", { name: "Set markup", exact: true });
  const percent = markup.getByRole("spinbutton", { name: "Markup on supplier cost", exact: true });
  const amountBackground = () => lines.locator(".p-selling-amount-field input").first().evaluate((input) =>
    getComputedStyle(input.closest(".pt-control") ?? input).backgroundColor);
  const originalBackground = await amountBackground();
  await openMarkup.click();
  await expect(percent).toBeFocused();
  expect(await markup.evaluate((form) => {
    const section = form.closest("[role='dialog']")?.querySelector('section[aria-label="Selling lines for Clarks Safari Pushkar"]');
    return Boolean(section && form.getBoundingClientRect().top < section.getBoundingClientRect().top);
  })).toBe(true);
  await expect(lines).toBeVisible();
  expect(await amountBackground()).toBe(originalBackground);
  await percent.fill("20");
  await markup.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(markup).toBeHidden();
  await expect(openMarkup).toBeFocused();
  await expect(amount).toHaveValue(originalAmount);

  await openMarkup.click();
  await percent.fill("20");
  await dialog.getByRole("radio", { name: "Rooms", exact: true }).click();
  await expect(dialog.getByText("Discard unsaved changes?", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(percent).toHaveValue("20");
  await expect(markup).toContainText("16,500");
  await expect(markup.getByText("New client price ₹5,46,606", { exact: true })).toBeVisible();
  await markup.getByRole("button", { name: "Save markup", exact: true }).click();
  await expect(markup).toBeHidden();
  await expect(lines).toContainText("16,500");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("complementary", { name: "Price summary" }).locator(".costing-sheet-client-total")).toContainText("5,46,606");

  await opener.click();
  await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
  await openMarkup.click();
  await markup.getByRole("radio", { name: "Amount", exact: true }).click();
  const flat = markup.getByRole("spinbutton", { name: "Markup amount", exact: true });
  const save = markup.getByRole("button", { name: "Save markup", exact: true });
  await flat.fill("500.5");
  await expect(save).toBeDisabled();
  await flat.fill("500");
  await expect(markup).toContainText("14,250");
  await save.click();
  await expect(markup).toBeHidden();
  await expect(lines).toContainText("14,250");
  await expect(amount).toBeEditable();
});

test("keeps the markup comparison aligned and within the modal on a phone", async ({ page }) => {
  const { dialog } = await openRoomRates(page);
  await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
  await dialog.getByRole("button", { name: "Set markup", exact: true }).click();
  const markup = dialog.getByRole("form", { name: "Set markup", exact: true });
  const totals = markup.locator(".q-costing-inline-markup-totals");
  await expect(totals.locator("dt")).toHaveText(["Supplier cost", "Current selling", "New selling"]);
  const newSelling = totals.getByText("New selling", { exact: true });
  const initialPosition = await newSelling.boundingBox();
  const percent = markup.getByRole("spinbutton", { name: "Markup on supplier cost", exact: true });
  await percent.fill("10");
  await expect(totals).toContainText("15,125");
  const updatedPosition = await newSelling.boundingBox();
  expect(updatedPosition?.x).toBe(initialPosition?.x);
  expect(updatedPosition?.y).toBe(initialPosition?.y);

  await page.setViewportSize({ width: 320, height: 740 });
  await expect(totals.locator("dt")).toHaveText(["Supplier cost", "Current selling", "New selling"]);
  const footer = markup.locator(".q-costing-inline-markup-footer");
  await expect(footer).toContainText("New client price");
  await expect(footer.getByRole("button", { name: "Save markup", exact: true })).toBeEnabled();
  expect(await markup.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});

test("hotel markup leaves the package price and another hotel's draft out of reconciliation", async ({ page }) => {
  await page.goto(costing);
  const dialog = page.getByRole("dialog", { name: "Room rates", exact: true });
  const price = page.getByRole("complementary", { name: "Price summary" }).locator(".costing-sheet-client-total");
  const close = dialog.getByRole("button", { name: "Close", exact: true });
  const openCustomerPrice = async (hotel: string) => {
    await page.getByRole("button", { name: `Room rates for ${hotel}`, exact: true }).click();
    await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
  };
  const amount = dialog.getByRole("textbox", { name: "Selling amount before tax", exact: true }).first();
  await expect(price).toContainText("5,46,317");
  await openCustomerPrice("Samode Haveli");
  const samodeDraft = Number((await amount.inputValue()).replace(/[^0-9]/g, "")) + 100_000;
  await amount.fill(String(samodeDraft));
  await dialog.getByRole("button", { name: "Save customer pricing", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("Pricing draft saved.");
  await close.click();
  await expect(price).toContainText("5,46,317");

  await openCustomerPrice("Clarks Safari Pushkar");
  await dialog.getByRole("button", { name: "Set markup", exact: true }).click();
  const markup = dialog.getByRole("form", { name: "Set markup", exact: true });
  await markup.getByRole("spinbutton", { name: "Markup on supplier cost", exact: true }).fill("10");
  await expect(markup).toContainText("15,125");
  await expect(markup).toContainText("Package price stays the same. Review the customer breakdown.");
  await markup.getByRole("button", { name: "Save markup", exact: true }).click();
  await expect(dialog.getByRole("region", { name: "Selling lines for Clarks Safari Pushkar" })).toContainText("15,125");
  await close.click();
  await expect(price).toContainText("5,46,317");
  await openCustomerPrice("Samode Haveli");
  expect(Number((await amount.inputValue()).replace(/[^0-9]/g, ""))).toBe(samodeDraft);
});

test("saves the selected hotel's selling amount without changing another hotel's price", async ({ page }) => {
  await page.goto(costing);
  const dialog = page.getByRole("dialog", { name: "Room rates", exact: true });
  const amount = dialog.getByRole("textbox", { name: "Selling amount before tax", exact: true }).first();
  const openCustomerPrice = async (hotel: string) => {
    await page.getByRole("button", { name: `Room rates for ${hotel}`, exact: true }).click();
    await dialog.getByRole("radio", { name: "Customer price", exact: true }).click();
    await expect(dialog.getByRole("heading", { name: hotel, exact: true })).toBeVisible();
  };
  const close = dialog.getByRole("button", { name: "Close", exact: true });

  await openCustomerPrice("Samode Haveli");
  const samodeAmount = await amount.inputValue();
  await close.click();

  await openCustomerPrice("Clarks Safari Pushkar");
  await amount.fill("7000");
  await dialog.getByRole("button", { name: "Save customer pricing", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("Pricing draft saved.");
  await close.click();

  await openCustomerPrice("Samode Haveli");
  await expect(amount).toHaveValue(samodeAmount);
  await close.click();
  await openCustomerPrice("Clarks Safari Pushkar");
  await expect(amount).toHaveValue("7,000");
  await close.click();

  await page.getByText("Pricing details", { exact: true }).click();
  await page.getByRole("button", { name: "Customer breakdown", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Detailed breakdown", exact: true })).toBeChecked();
  await page.getByRole("combobox", { name: "Service", exact: true }).click();
  await expect(page.getByRole("option", { name: /Jaipur airport pickup/ })).toBeVisible();
});
