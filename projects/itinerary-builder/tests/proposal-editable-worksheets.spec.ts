import { expect, test, type Locator } from "@playwright/test";

const worksheetUrl = "/proposal.html?version=af&proposal=v4t-rajasthan&section=Itinerary&journeyLayout=editable-worksheet";

async function topOf(locator: Locator) {
  return locator.evaluate((element) => Math.round(element.getBoundingClientRect().top));
}

for (const width of [1440, 390]) {
  test(`the proposal card scrolls away above the worksheet tabs at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(worksheetUrl);

    const scrollArea = page.locator(".pt-shell__scroll");
    const header = page.getByRole("heading", { level: 1 });
    const accommodation = page.getByRole("tab", { name: "Accommodation", exact: true });
    const transport = page.getByRole("tab", { name: "Transport", exact: true });
    await accommodation.click();
    await expect(header).toBeInViewport();
    await expect(page.getByRole("table", { name: "Trip accommodation" })).toBeVisible();

    const worksheet = page.getByRole("tabpanel");
    await worksheet.hover({ position: { x: 10, y: 20 } });
    await page.mouse.wheel(0, 600);
    await expect(header).not.toBeInViewport();
    await expect(accommodation).toBeInViewport();
    await expect.poll(() => topOf(page.locator(".jb-head"))).toBe(await topOf(scrollArea));

    await transport.click();
    await expect(header).not.toBeInViewport();
    await expect(transport).toBeInViewport();
    await expect(page.getByRole("heading", { name: "Transport", exact: true })).toBeInViewport();

    await page.mouse.wheel(0, -2000);
    await expect(header).toBeInViewport();
    await expect(page.getByRole("button", { name: "Save proposal", exact: true })).toBeInViewport();
  });
}

for (const width of [1440, 390]) {
  test(`tier controls belong to each worksheet header at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(worksheetUrl);
    const tabs = page.getByRole("tablist", { name: "Proposal sections", exact: true });
    const tierGroup = (scope: Locator) => scope.getByRole("radiogroup", { name: "Proposal options", exact: true });
    await tabs.getByRole("tab", { name: "Accommodation", exact: true }).click();
    const accommodation = page.getByRole("region", { name: "Accommodation", exact: true });
    await tierGroup(accommodation).getByRole("radio", { name: "Premium", exact: true }).click();
    await expect(tierGroup(accommodation).getByRole("radio", { name: "Premium", exact: true })).toBeChecked();
    await expect(accommodation.getByRole("button", { name: "Add accommodation", exact: true }).first()).toBeVisible();

    for (const { name, region } of [
      { name: "Transport", region: "Transport" },
      { name: "Extras", region: "Extras" },
      { name: "Costing", region: "Proposal costing" },
    ]) {
      await tabs.getByRole("tab", { name, exact: true }).click();
      const worksheet = page.getByRole("region", { name: region, exact: true });
      await expect(tierGroup(worksheet).getByRole("radio", { name: "Premium", exact: true })).toBeChecked();
      await expect(worksheet.getByRole("button", { name: "Manage options", exact: true })).toBeVisible();
      await expect(page.getByRole("radiogroup", { name: "Proposal options", exact: true })).toHaveCount(1);
      await expect(tierGroup(page.locator(".jb-head"))).toHaveCount(0);
    }
  });
}

test("switching tiers from the Costing header still protects an unsaved rate", async ({ page }) => {
  await page.goto(worksheetUrl);
  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  const worksheet = page.getByRole("region", { name: "Proposal costing", exact: true });
  const comfort = worksheet.getByRole("radio", { name: "Comfort", exact: true });
  const premium = worksheet.getByRole("radio", { name: "Premium", exact: true });
  await worksheet.getByRole("tab", { name: "Activities", exact: true }).click();
  await worksheet.getByRole("button", { name: /^(Edit|Enter) rate for / }).first().click();
  const rate = worksheet.getByLabel(/^Rate for /);
  await rate.fill("876");
  const confirmation = page.getByRole("dialog", { name: "Leave unsaved costing changes?", exact: true });
  await premium.click();
  await confirmation.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(rate).toHaveValue("876");
  await expect(comfort).toBeChecked();

  await premium.click();
  await confirmation.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(premium).toBeChecked();
  await expect(rate).toHaveCount(0);
});

test("hotel replacement stays over the worksheet and keeps dates and rooms", async ({ page }) => {
  await page.goto(worksheetUrl);
  await page.getByRole("tab", { name: "Accommodation", exact: true }).click();
  const hotel = page.getByRole("button", { name: "Change accommodation for Samode Haveli" });
  await hotel.click();

  const picker = page.getByRole("dialog", { name: "Choose another hotel" });
  await expect(picker).toBeVisible();
  await expect(page.locator(".journey-worksheet")).toBeVisible();
  await picker.getByRole("searchbox", { name: "Search hotels by name or area" }).fill("Pink Courtyard");
  await picker.getByRole("button", { name: /Pink Courtyard Haveli/ }).click();
  await picker.getByRole("button", { name: "Change hotel", exact: true }).click();

  await expect(picker).toHaveCount(0);
  const changed = page.getByRole("button", { name: "Change accommodation for Pink Courtyard Haveli" });
  await expect(changed).toBeFocused();
  const row = page.getByRole("row").filter({ has: changed });
  await expect(row.getByRole("cell").nth(1)).toContainText("6 Feb 2027");
  await expect(row.getByRole("cell").nth(2)).toContainText("9 Feb 2027");
  await expect(row.getByRole("cell").nth(7)).toHaveText("4");
});

for (const width of [1440, 390]) test(`accommodation opens complete pickers on the first click at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(worksheetUrl);
  await page.getByRole("tab", { name: "Accommodation", exact: true }).click();
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Change accommodation for Samode Haveli" }) });
  const edit = (name: string) => row.getByRole("button", { name: `Edit ${name} for Samode Haveli` });
  const picker = (name: string) => page.getByRole("dialog", { name, exact: true });
  const apply = (name: string) => picker(name).getByRole("button", { name: "Apply", exact: true });
  const before = await row.boundingBox();

  await edit("check-out").click();
  const calendar = picker("Check-out").getByRole("grid", { name: "Choose check-out" });
  await expect(calendar.locator('[data-date="2027-02-06"]')).toHaveAttribute("aria-disabled", "true");
  await expect(calendar.locator('[data-date="2027-02-09"]')).toBeFocused();
  const after = await row.boundingBox();
  expect(after?.width).toBe(before?.width);
  expect(after?.height).toBe(before?.height);
  await calendar.locator('[data-date="2027-02-08"]').click();
  await expect(edit("check-out")).toHaveText("8 Feb 2027");
  await expect(edit("check-out")).toBeFocused();

  await edit("meal plan").click();
  await expect(picker("Meal plan").getByRole("radio")).toHaveCount(4);
  await expect(picker("Meal plan").getByRole("radio", { name: "Breakfast", exact: true })).toBeFocused();
  await picker("Meal plan").getByRole("radio", { name: "Half board", exact: true }).click();
  await apply("Meal plan").click();
  await expect(edit("meal plan")).toHaveText("MAP");

  await edit("room category").click();
  await expect(picker("Room category").getByRole("radio", { name: "Standard", exact: true })).toBeVisible();
  await picker("Room category").getByRole("radio", { name: "Deluxe", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(edit("room category")).toHaveText("Standard, Deluxe");
  await expect(edit("room category")).toBeFocused();
  await edit("room category").click();
  await picker("Room category").getByRole("radio", { name: "Deluxe", exact: true }).click();
  await apply("Room category").click();
  await expect(edit("room category")).toHaveText("Deluxe");

  await edit("nights").click();
  await picker("Nights").getByRole("button", { name: "More nights" }).click();
  await apply("Nights").click();
  await expect(edit("check-out")).toHaveText("9 Feb 2027");

  await edit("rooms").click();
  await picker("Rooms").getByRole("button", { name: "Fewer rooms" }).click();
  await apply("Rooms").click();
  await expect(edit("rooms")).toHaveText("3");
});

test("the selected day includes its description and weather and saves a meal from a dialog", async ({ page }) => {
  await page.goto(worksheetUrl);
  const itinerary = page.getByRole("region", { name: "Day-by-day itinerary" });
  const first = itinerary.getByRole("button", { name: /Day 01.*First light in the Pink City/ });
  await first.click();

  const summary = itinerary.locator(".journey-day-agenda__intro");
  await expect(summary.getByText("Drop your bags", { exact: false })).toBeVisible();
  await expect(summary.getByText("mostly sunny", { exact: false })).toBeVisible();
  const selectedColor = await first.locator("..").evaluate((element) => getComputedStyle(element).backgroundColor);
  await expect(summary).toHaveCSS("background-color", selectedColor);

  const plan = itinerary.getByRole("region", { name: "Day plan" });
  const addMeal = plan.getByRole("button", { name: "Add meal", exact: true });
  await addMeal.click();
  const picker = page.getByRole("dialog", { name: "Add a meal", exact: true });
  await expect(picker.getByRole("searchbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(addMeal).toBeFocused();
  await addMeal.click();
  await picker.getByRole("button", { name: "Add manually", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add a meal yourself", exact: true });
  await editor.getByRole("textbox", { name: "Name", exact: true }).fill("Lunch near the City Palace");
  await editor.getByRole("button", { name: "Add to Day 1", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(plan.getByText("Lunch near the City Palace", { exact: true })).toBeVisible();

  await itinerary.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(plan.getByText("Lunch near the City Palace", { exact: true })).toHaveCount(0);
  await itinerary.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(plan.getByText("Lunch near the City Palace", { exact: true })).toBeVisible();
  await page.reload();
  await expect(plan.getByText("Lunch near the City Palace", { exact: true })).toBeVisible();
});

test("the itinerary header contains route controls and keeps Settings beside the tabs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(worksheetUrl);
  const itinerary = page.getByRole("region", { name: "Day-by-day itinerary" });
  const editRoute = itinerary.getByRole("button", { name: "Edit route", exact: true });
  await expect(itinerary.getByText("9 days", { exact: true })).toHaveCount(0);
  await expect(itinerary.getByRole("button", { name: "Add day", exact: true })).toBeVisible();
  const tabs = page.getByRole("tablist", { name: "Proposal sections", exact: true });
  const settings = page.locator(".jb-navrow").getByRole("button", { name: "Settings", exact: true });
  await expect(tabs).toBeVisible();
  await expect(settings).toBeInViewport();
  const tabRect = await tabs.boundingBox();
  const settingRect = await settings.boundingBox();
  expect(settingRect!.x).toBeGreaterThan(tabRect!.x + tabRect!.width);
  expect(Math.abs(settingRect!.y - tabRect!.y)).toBeLessThan(15);

  await editRoute.click();
  const route = page.getByRole("dialog", { name: "Edit route", exact: true });
  await expect(route.getByRole("button", { name: "Save route", exact: true })).toBeInViewport();
  const editLocations = route.getByRole("button", { name: "Edit locations", exact: true });
  await editLocations.click();
  const locations = page.getByRole("dialog", { name: "Edit pickup and drop-off", exact: true });
  await expect(locations.getByRole("combobox", { name: "Pickup location", exact: true })).toBeFocused();
  await locations.getByRole("button", { name: "Done", exact: true }).click();
  await expect(editLocations).toBeFocused();
  await route.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(route).toHaveCount(0);
  await expect(editRoute).toBeFocused();
});

test("the place library stays within its dialog and can page through results on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(worksheetUrl);
  await page.getByRole("button", { name: /Day 01.*First light in the Pink City/ }).click();
  await page.getByRole("button", { name: "Add place", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a place", exact: true });
  const results = dialog.getByRole("list", { name: "Results", exact: true });
  await expect(results.getByRole("listitem")).toHaveCount(5);
  const firstPage = await results.innerText();
  await dialog.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(results).not.toHaveText(firstPage);
  const overflow = await dialog.locator(".pt-overlay-body").evaluate((body) => [
    body.scrollWidth - body.clientWidth, body.scrollHeight - body.clientHeight,
  ]);
  expect(overflow).toEqual([0, 0]);
});

for (const width of [1440, 390]) {
  test(`adding a day puts keyboard focus on the new day at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(worksheetUrl);
    const itinerary = page.getByRole("region", { name: "Day-by-day itinerary" });
    const addDay = itinerary.getByRole("button", { name: "Add day", exact: true });
    const confirmation = page.getByRole("alertdialog", { name: "Add Day 10?", exact: true });
    await addDay.press("Enter");
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(addDay).toBeFocused();

    await page.keyboard.press("Enter");
    await confirmation.getByRole("button", { name: "Add day", exact: true }).press("Enter");
    await expect(confirmation).toHaveCount(0);
    const addedDay = itinerary.getByRole("button", { name: /^Day 10\b/ });
    await expect(addedDay).toHaveAttribute("aria-expanded", "true");
    await expect(addedDay).toBeFocused();
    await page.keyboard.press("Space");
    await expect(addedDay).toHaveAttribute("aria-expanded", "false");
  });
}

test("the itinerary shows the full trip and opens one visit schedule at a time", async ({ page }) => {
  await page.goto(worksheetUrl);
  const itinerary = page.getByRole("region", { name: "Day-by-day itinerary" });
  const days = itinerary.getByRole("list", { name: "Trip days" });
  const first = days.getByRole("button", { name: /Day 01.*First light in the Pink City/ });
  const second = days.getByRole("button", { name: /Day 02.*Up to Amber Fort/ });
  const plan = itinerary.getByRole("region", { name: "Day plan" });

  await expect(days.locator(":scope > li")).toHaveCount(9);
  await expect(first.locator("img")).toHaveJSProperty("complete", true);
  await expect(first).toHaveAttribute("aria-expanded", "false");
  await expect(plan).toHaveCount(0);
  await first.press("Enter");
  await expect(plan.getByRole("button", { name: /Hawa Mahal and Bapu Bazaar.*Rename/ })).toBeVisible();
  await expect(plan.getByRole("button", { name: "Add place" })).toBeVisible();

  await second.click();
  await expect(first).toHaveAttribute("aria-expanded", "false");
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(plan).toHaveCount(1);
  await page.reload();
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await second.click();
  await expect(plan).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  const editDay = days.getByRole("button", { name: "Edit day 1", exact: true });
  await editDay.click();
  await expect(page.getByRole("region", { name: "Weather" })).toBeVisible();
  await page.locator(".lb-panel").getByRole("button", { name: "Close", exact: true }).click();
  await expect(editDay).toBeFocused();
  await expect(first).toHaveAttribute("aria-expanded", "true");
});

test("transport and flight editors open over the worksheet", async ({ page }) => {
  await page.goto(worksheetUrl);
  await page.getByRole("tab", { name: "Transport", exact: true }).click();
  const addTransport = page.getByRole("button", { name: "Add transport", exact: true });
  await addTransport.click();
  const transport = page.getByRole("dialog", { name: "Add transport", exact: true });
  await transport.getByRole("textbox", { name: "Route / leg" }).fill("Jaipur station to hotel");
  await transport.getByRole("combobox", { name: "Vehicle name" }).fill("Private sedan");
  await transport.getByRole("button", { name: "Add transport", exact: true }).click();
  await expect(transport).toHaveCount(0);
  const transportActions = page.getByRole("button", { name: "Actions for Jaipur station to hotel", exact: true });
  await transportActions.click();
  await page.getByRole("menuitem", { name: "Edit transport", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Edit transport", exact: true });
  await expect(edit.getByRole("combobox", { name: "Vehicle name" })).toHaveValue("Private sedan");
  await edit.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(edit).toHaveCount(0);

  const addFlight = page.getByRole("button", { name: "Add flight", exact: true });
  await addFlight.click();
  const flight = page.getByRole("dialog", { name: "Add a flight", exact: true });
  await expect(flight.getByRole("textbox", { name: "From" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(addFlight).toBeFocused();
});

test("extras use the same worksheet and confirmation as other trip arrangements", async ({ page }) => {
  await page.goto(worksheetUrl);
  await page.getByRole("tab", { name: "Extras", exact: true }).click();
  const addExtra = page.getByRole("button", { name: "Add extra", exact: true });
  await addExtra.click();
  const extra = page.getByRole("dialog", { name: "Add extra", exact: true });
  await extra.getByRole("textbox", { name: "Name" }).fill("Museum admission");
  await extra.getByRole("button", { name: "Add extra", exact: true }).click();
  await expect(extra).toHaveCount(0);
  const actions = page.getByRole("button", { name: "Actions for Museum admission", exact: true });
  await actions.click();
  await page.getByRole("menuitem", { name: "Remove extra", exact: true }).click();
  const removal = page.getByRole("alertdialog", { name: "Remove Museum admission?", exact: true });
  await removal.getByRole("button", { name: "Keep extra", exact: true }).click();
  await expect(actions).toBeFocused();
  await actions.click();
  await page.getByRole("menuitem", { name: "Remove extra", exact: true }).click();
  await removal.getByRole("button", { name: "Remove extra", exact: true }).click();
  await expect(actions).toHaveCount(0);
  await expect(addExtra).toBeFocused();
});
