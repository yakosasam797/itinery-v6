import { expect as baseExpect, test } from "@playwright/test";

const proposal = "/proposal.html?version=ab&proposal=v4q-rajasthan";
const customer = `${proposal}&customerPreview=1&previewLayout=journey-rajasthan&brand=travel-munk`;

test.use({ actionTimeout: 15_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

test("the Rajasthan timeline shows booking status and hotel-specific family rooming", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary`);
  await expect(page.getByText("Across Rajasthan, from forts to lakes", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Sun 14 Feb · Udaipur", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Not booked", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^(Costed|Needs pricing)$/)).toHaveCount(0);
  await page.getByRole("button", { name: "More for Clarks Safari Pushkar", exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Edit stay", exact: true }).click();
  await page.getByRole("button", { name: "Rooms at this hotel", exact: true }).click();
  await expect(page.getByText(/5 travellers.*another hotel/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();
});

test("a fully assigned stay offers a replacement path and hands the changed stay to Costing", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary`);
  const firstDay = page.getByRole("article", { name: /^Day 1,/ });
  await firstDay.getByRole("button", { name: "Add", exact: true }).click();
  await firstDay.getByRole("button", { name: "Add stay", exact: true }).click();
  const search = page.getByPlaceholder("Search hotels by name or area");
  await search.fill("Rambagh Palace");
  await page.getByRole("button", { name: /Rambagh Palace/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("All 10 travellers are already assigned for these dates.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to itinerary", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Add room", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit Samode Haveli", exact: true }).click();
  const stayEditor = page.locator(".lb-panel");
  await expect(stayEditor.getByRole("button", { name: "Choose another hotel", exact: true })).toHaveCount(0);
  await stayEditor.getByRole("button", { name: "Back", exact: true }).click();
  await search.fill("Rambagh Palace");
  await page.getByRole("button", { name: /Rambagh Palace/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Save and open Costing", exact: true }).click();
  const editor = page.locator(".o-costing-editor");
  await expect(editor.getByRole("heading", { name: "Rambagh Palace", exact: true })).toBeVisible();
  await expect(editor.getByLabel("Total supplier cost for this stay")).toHaveCount(0);
  await editor.getByRole("button", { name: "Enter supplier quote", exact: true }).click();
  await expect(editor.getByLabel("Total supplier cost for this stay")).toBeEmpty();
  await expect(editor.getByText("₹92,232", { exact: true })).toHaveCount(0);
});

test("the stay has a compact price and booking header, and its meal plan reaches Costing", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary`);
  const firstDay = page.getByRole("article", { name: /^Day 1,/ });
  await expect(firstDay.getByText("₹92,232", { exact: true })).toHaveCount(0);
  await firstDay.getByRole("button", { name: "More for Samode Haveli", exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit stay", exact: true }).click();
  const stay = page.locator(".lb-panel");
  const hero = stay.locator(".ms-hero");
  await expect(hero.getByRole("radio", { name: "Not booked", exact: true })).toBeChecked();
  await expect(stay.getByText("₹92,232", { exact: true })).toBeVisible();
  await stay.getByRole("radio", { name: "Half board", exact: true }).click();
  await expect(stay.getByText("₹92,232", { exact: true })).toHaveCount(0);
  await expect(stay.getByText("Price pending", { exact: true })).toBeVisible();
  await expect(hero.getByRole("radio", { name: "Not booked", exact: true })).toBeChecked();
  await hero.getByRole("radio", { name: "Booked", exact: true }).click();
  await expect(stay.getByLabel(/Confirmation number/)).toBeVisible();
  await expect(hero.getByRole("radio", { name: "Booked", exact: true })).toBeChecked();
  await stay.getByRole("button", { name: "Save and open Costing", exact: true }).click();

  const editor = page.locator(".o-costing-editor");
  await expect(editor.getByRole("heading", { name: "Samode Haveli", exact: true })).toBeVisible();
  await expect(editor.getByText(/Breakfast and dinner/i).filter({ visible: true }).first()).toBeVisible();
  await editor.getByRole("button", { name: "Enter supplier quote", exact: true }).click();
  await expect(editor.getByLabel("Total supplier cost for this stay")).toBeEmpty();
  await expect(editor.getByText("₹92,232", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Itinerary", exact: true }).click();
  await expect(firstDay.getByRole("listitem", { name: /Samode Haveli/ }).first().getByText("Booked", { exact: true })).toBeVisible();
});

test("the example quote has a clear source and can be replaced with blank room rate inputs", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary`);
  const firstDay = page.getByRole("article", { name: /^Day 1,/ });
  await firstDay.getByRole("button", { name: "More for Samode Haveli", exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit stay", exact: true }).click();
  await page.getByRole("radio", { name: "Booked", exact: true }).click();
  await page.getByRole("button", { name: "Save and open Costing", exact: true }).click();
  const editor = page.locator(".o-costing-editor");
  await expect(editor.getByText("Saved example quote", { exact: true })).toBeVisible();
  await expect(editor.getByLabel("Supplier or vendor")).toHaveCount(0);
  await editor.getByRole("button", { name: "Enter supplier quote", exact: true }).click();
  await expect(editor.getByLabel("Total supplier cost for this stay")).toBeEmpty();
  await expect(editor.getByText(/CP\s*\/\s*CPAI/).first()).toBeVisible();
  await editor.getByRole("radio", { name: "Room rates", exact: true }).click();
  await expect(editor.getByText("Calculated supplier total", { exact: true })).toBeVisible();
  await expect(editor.getByText("Pending rates", { exact: true })).toBeVisible();
  await expect(editor.getByRole("textbox", { name: /^Rate for charge 1 ·/ })).toBeEmpty();
  const extras = editor.locator("details", { hasText: "Extra beds and child rates" });
  await expect(extras).not.toHaveAttribute("open");
  await extras.getByText("Extra beds and child rates", { exact: true }).click();
  await expect(extras.getByRole("textbox", { name: /Child age/ }).first()).toBeVisible();
  await editor.getByRole("button", { name: "Save quote", exact: true }).click();
  await expect(editor.getByRole("textbox", { name: /^Rate for charge 1 ·/ })).toBeFocused();
  await expect(editor.getByText("Enter the quoted rate.", { exact: true }).first()).toBeVisible();
  await editor.getByLabel("Supplier or vendor").fill("Samode reservations");
  const rooms = editor.locator(".q-costing-charge").filter({ hasText: /^Room \d+ · (Standard|Deluxe)/ });
  await expect(rooms).toHaveCount(3);
  for (const room of await rooms.all()) {
    await room.getByRole("textbox", { name: /^Rate for charge/ }).fill("1000");
  }
  await editor.getByRole("button", { name: "Save quote", exact: true }).click();
  await expect(editor.getByText("Saved supplier quote", { exact: true })).toBeVisible();
  await expect(editor.getByText("₹9,000", { exact: true }).first()).toBeVisible();
  await expect(editor.getByText("Saved example quote", { exact: true })).toHaveCount(0);
  await editor.getByRole("button", { name: /^Add breakfast supplement$/i }).click();
  const supplement = editor.locator(".q-costing-charge").filter({ hasText: /Breakfast supplement/i });
  await expect(supplement.getByLabel(/^Rate for charge/)).toBeEmpty();
  await supplement.getByLabel(/^Rate for charge/).fill("500");
  await editor.getByRole("button", { name: "Save quote", exact: true }).click();
  await expect(editor.getByText("₹10,500", { exact: true }).first()).toBeVisible();
  await expect(editor.getByText(/Includes meal supplements of/).first()).toContainText("₹1,500");
});

test("Costing uses the shared option pills and keeps the selected service card beside its editor", async ({ page }) => {
  await page.goto(`${proposal}&section=Costing`);
  const nav = page.getByRole("group", { name: "Costing options" });
  await expect(nav.getByRole("button", { name: /^Comfort/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Partially priced", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("meter", { name: "Required services costed" })).toHaveCount(0);
  const editor = page.locator(".o-costing-editor");
  await page.getByRole("button", { name: "Edit costing for Samode Haveli", exact: true }).click();
  const selectedCard = editor.locator(".q-costing-editor-card");
  await expect(selectedCard.getByRole("heading", { name: "Samode Haveli" })).toBeVisible();
  await expect(selectedCard.locator("img")).toBeVisible();
  await nav.getByRole("button", { name: "Premium", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit costing for Rambagh Palace", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit costing for Jaipur airport pickup", exact: true }).click();
  await expect(selectedCard.getByRole("heading", { name: "Jaipur airport pickup" })).toBeVisible();
  await expect(selectedCard.locator("img")).toBeVisible();
});

test("the plus button manages and adds proposal options from Itinerary and Costing", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary`);
  const plus = page.getByRole("button", { name: "Manage options", exact: true });
  await expect(page.getByRole("button", { name: "Option actions", exact: true })).toHaveCount(0);
  await plus.press("Enter");
  const manager = page.getByRole("dialog", { name: "Manage options" });
  const firstName = manager.getByRole("textbox", { name: "Option 1 name" });
  await expect(firstName).toHaveValue("Comfort");
  await expect(manager.getByRole("textbox", { name: "Option 2 name" })).toHaveValue("Premium");
  await firstName.fill("Classic");
  await firstName.press("Enter");
  await manager.getByRole("button", { name: "Add option", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add option" });
  await add.getByRole("textbox", { name: "New option name" }).fill("Family Plus");
  await add.getByRole("button", { name: "Add option", exact: true }).click();
  await expect(manager.getByRole("textbox", { name: "Option 3 name" })).toHaveValue("Family Plus");
  await manager.getByRole("button", { name: "Done", exact: true }).click();
  await expect(plus).toBeFocused();

  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  await expect(page.getByRole("button", { name: "Option actions", exact: true })).toHaveCount(0);
  await page.getByRole("group", { name: "Costing options" }).getByRole("button", { name: "Manage options", exact: true }).click();
  await expect(manager.getByRole("textbox", { name: "Option 1 name" })).toHaveValue("Classic");
  await expect(manager.getByRole("textbox", { name: "Option 3 name" })).toHaveValue("Family Plus");
});

test("customer sees both source selling prices and the optional extra without staff costs", async ({ page }) => {
  await page.goto(customer);
  await expect(page.getByText(/5 adults · 4 children \(ages 13, 9, 4, 7\) · 1 infant/).first()).toBeVisible();
  const comfort = page.getByRole("radio", { name: /^Comfort/ }).first();
  const premium = page.getByRole("radio", { name: /^Premium/ }).first();
  await expect(comfort).toHaveAccessibleName(/₹5,68,260/);
  await expect(premium).toHaveAccessibleName(/₹14,79,450/);
  await page.getByRole("button", { name: "See full price breakdown" }).click();
  await expect(page.getByText("₹3,06,217", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/₹3,600 per person/).first()).toBeVisible();
  await expect(page.getByText(/Illustrative supplier cost|Agency margin/)).toHaveCount(0);
  await premium.press("Space");
  await expect(page.getByText("₹8,25,863", { exact: true }).first()).toBeVisible();
});

test("Overview edits the lead, child ages and requested route in the proposal form without rewriting the day plan", async ({ page }) => {
  await page.goto(`${proposal}&section=Overview`);
  const requirements = page.getByRole("region", { name: "Trip requirements", exact: true });
  const travellers = page.getByRole("region", { name: "Travellers", exact: true });
  await expect(requirements.getByText("Destination description")).toHaveCount(0);
  await expect(travellers.getByText(/names? pending/i)).toHaveCount(0);
  await requirements.getByRole("button", { name: "Edit requirements" }).click();
  const form = page.getByRole("form", { name: "Edit trip requirements" });
  await expect(form.getByText("Route and dates")).toBeVisible();
  await form.getByRole("combobox", { name: "Lead traveller" }).click();
  await page.getByPlaceholder("Search or type a name").fill("Maya Sharma");
  await page.getByRole("button", { name: /Use this name/ }).click();
  await form.getByRole("spinbutton", { name: /Age of child/ }).first().fill("13");
  await form.getByRole("textbox", { name: "Stop 1 place" }).fill("Amer");
  await form.getByRole("button", { name: "Save requirements" }).click();
  await expect(travellers.getByText("Maya Sharma")).toBeVisible();
  const route = requirements.getByRole("list", { name: "Trip route" });
  await expect(route).toContainText("Amer");
  await expect(route).toContainText("Ajmer");
  await expect(page.getByRole("region", { name: "Itinerary summary" })).toContainText("Jaipur");
  await page.reload();
  await expect(travellers.getByText("Maya Sharma")).toBeVisible();
  await requirements.getByRole("button", { name: "Edit requirements" }).click();
  await expect(form.getByRole("spinbutton", { name: /Age of child/ }).first()).toHaveValue("13");
});

test("Services shares the itinerary toolbar and keeps the selected category through reload and edits", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary&tab=flights`);
  const tabs = page.getByRole("group", { name: "Route, options and customer view" });
  await expect(tabs.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "Premium", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a flight", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add transport", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Add a flight", exact: true }).first().click();
  const from = page.getByRole("textbox", { name: "From", exact: true });
  await expect(from).toBeEmpty();
  await expect(page.getByRole("textbox", { name: "To", exact: true })).toHaveValue("Jaipur");
  await from.fill("Jaipur");
  await page.getByRole("button", { name: "Add to itinerary", exact: true }).click();
  await expect(page.getByText("Enter a different arrival airport or city.")).toBeVisible();
  await from.fill("Bengaluru");
  await page.getByRole("button", { name: "Add to itinerary", exact: true }).click();
  await expect(page.getByRole("button", { name: "Bengaluru → Jaipur. View details", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Transport", exact: true }).click();
  await expect(page.getByRole("button", { name: "Bengaluru → Jaipur. View details", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add a flight", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add transport", exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Places", exact: true }).click();
  const firstPlace = "Hawa Mahal and Bapu Bazaar";
  await page.getByRole("button", { name: `More for ${firstPlace}` }).click();
  await page.getByRole("menuitem", { name: "View details" }).click();
  await expect(page.getByRole("heading", { name: firstPlace, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: `${firstPlace}. Rename` }).click();
  const name = page.getByRole("textbox", { name: "Name of the place" });
  await name.fill("Hawa Mahal walk");
  await name.press("Enter");
  await tabs.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("button", { name: `${firstPlace}. Rename` })).toBeVisible();
  await tabs.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Hawa Mahal walk. Rename" })).toBeVisible();
  await page.getByRole("button", { name: "Customer view" }).click();
  await expect(page.getByRole("complementary", { name: "Customer view" })).toBeVisible();
  await page.getByRole("button", { name: "Close customer view" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const popupReady = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Customer view" }).click();
  const popup = await popupReady;
  await expect(popup).toHaveURL(/customerPreview=1/);
});

test("Overview places price directly below Travellers even when Trip requirements is taller", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${proposal}&section=Overview`);
  const requirements = page.getByRole("region", { name: "Trip requirements", exact: true });
  const travellers = page.getByRole("region", { name: "Travellers", exact: true });
  const summary = page.getByRole("region", { name: "Itinerary summary", exact: true });
  const price = page.getByRole("region", { name: "Proposal price", exact: true });
  await expect(price).toBeVisible();
  await expect(requirements.getByRole("list", { name: "Trip route" })).toBeVisible();
  await expect(travellers.getByRole("heading", { name: "Lead traveller contact" })).toBeVisible();
  const [tripBox, partyBox, summaryBox, priceBox] = await Promise.all([
    requirements.boundingBox(), travellers.boundingBox(), summary.boundingBox(), price.boundingBox(),
  ]);
  expect(tripBox!.y).toBeCloseTo(partyBox!.y, 0);
  expect(tripBox!.x).toBeLessThan(partyBox!.x);
  expect(priceBox!.x).toBeCloseTo(partyBox!.x, 0);
  expect(summaryBox!.x).toBeCloseTo(tripBox!.x, 0);
  const leftGap = summaryBox!.y - (tripBox!.y + tripBox!.height);
  const rightGap = priceBox!.y - (partyBox!.y + partyBox!.height);
  expect(rightGap).toBeCloseTo(leftGap, 0);
  expect(rightGap).toBeLessThan(32);
  const surfaces = await page.locator(".n-overview__heading, .pt-sidebar").evaluateAll(
    (elements) => elements.map((element) => getComputedStyle(element).backgroundColor),
  );
  expect(surfaces).toHaveLength(5);
  expect(new Set(surfaces).size).toBe(1);
});

test("Overview shows the saved proposal route in order across a horizontal row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${proposal}&section=Overview`);
  const route = page.getByRole("list", { name: "Trip route" });
  const stops = route.getByRole("listitem");
  const expectedStops = [
    /Jaipur.*3 nights/, /Ajmer.*Day stop/, /Pushkar.*1 night/,
    /Jodhpur.*2 nights/, /Ranakpur.*Day stop/, /Udaipur.*2 nights/,
  ];
  await expect(stops).toHaveCount(6);
  await expect(stops).toHaveText(expectedStops);
  await expect(route.locator("time")).toHaveCount(0);
  const desktop = await stops.evaluateAll((items) => items.map((item) => {
    const { left, top } = item.getBoundingClientRect();
    return { left, top };
  }));
  expect(new Set(desktop.map(({ top }) => top)).size).toBe(1);
  expect(desktop.map(({ left }) => left)).toEqual(desktop.map(({ left }) => left).sort((a, b) => a - b));
  expect(new Set(desktop.map(({ left }) => left)).size).toBe(6);

  await page.setViewportSize({ width: 390, height: 860 });
  await expect(stops).toHaveCount(6);
  const [first, second] = await Promise.all([stops.nth(0).boundingBox(), stops.nth(1).boundingBox()]);
  expect(first!.y).toBeCloseTo(second!.y, 0);
  expect(first!.x).toBeLessThan(second!.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("tab", { name: "Itinerary", exact: true }).click();
  await page.getByRole("button", { name: /^Day 1 is in Jaipur/ }).click();
  await page.getByPlaceholder("Search a city or region").fill("Amer countryside");
  await page.getByRole("button", { name: /^Use .*Amer countryside/ }).click();
  await expect(page.getByRole("button", { name: /^Day 1 is in Amer countryside/ })).toBeVisible();
  await page.getByRole("tab", { name: "Overview", exact: true }).click();
  await expect(stops).toHaveText(expectedStops);
  await page.reload();
  await expect(stops).toHaveText(expectedStops);
});

test("service selling edits in Costing keep the package and breakdown in sync", async ({ page, context }) => {
  await page.goto(`${proposal}&section=Costing`);
  await page.getByRole("button", { name: "Edit costing for Samode Haveli", exact: true }).click();
  const editor = page.locator(".o-costing-editor");
  await editor.getByRole("button", { name: "Edit example quote", exact: true }).click();
  await editor.getByLabel("Supplier or vendor").clear();
  await editor.getByRole("button", { name: "Save example", exact: true }).click();
  await expect(editor.getByRole("alert")).toHaveText("Enter the supplier name.");
  await editor.getByText("Selling & margin", { exact: true }).click();
  await expect(editor.getByRole("button", { name: "Apply service markup" })).toBeDisabled();
  await editor.getByLabel("Markup on supplier cost").fill("45");
  await editor.getByRole("button", { name: "Apply service markup" }).click();
  await expect(editor.getByText(/selling amount saved/i)).toBeVisible();
  await editor.getByRole("button", { name: "Close editor" }).click();
  await expect(page.getByText("₹5,74,178", { exact: true }).first()).toBeVisible();

  const preview = await context.newPage();
  await preview.goto(customer);
  await expect(preview.getByRole("radio", { name: /^Comfort/ }).first()).toHaveAccessibleName(/₹5,74,178/);
  await expect(preview.getByRole("radio", { name: /^Premium/ }).first()).toHaveAccessibleName(/₹14,79,450/);
  await preview.getByRole("button", { name: "See full price breakdown" }).click();
  await expect(preview.getByText(/₹3,600 per person/).first()).toBeVisible();
});

test("package markup can reconcile included charges without changing optional extras", async ({ page, context }) => {
  await page.goto(`${proposal}&section=Costing`);
  await page.getByRole("button", { name: "Set package margin", exact: true }).click();
  await page.getByLabel("Markup", { exact: true }).fill("45");
  await page.getByRole("checkbox", { name: /Scale included charges/ }).check();
  await page.getByRole("button", { name: "Save selling price", exact: true }).click();
  await expect(page.getByText("₹5,93,264", { exact: true }).first()).toBeVisible();

  const preview = await context.newPage();
  await preview.goto(customer);
  await expect(preview.getByRole("radio", { name: /^Comfort/ }).first()).toHaveAccessibleName(/₹5,93,264/);
  await preview.getByRole("button", { name: "See full price breakdown" }).click();
  await expect(preview.getByText(/₹3,600 per person/).first()).toBeVisible();
});
