import { expect, test, type Page } from "@playwright/test";

const rajasthan = "&proposal=v5g-across-rajasthan&section=Itinerary";
const workspace = "/proposal.html?version=am" + rajasthan;
const dayTitle = "Amber Fort at our own pace";
const supplementName = "Jaipur workshop materials";
const timelineDays = ".mt-trip[data-tab=itinerary] > .mt-day";

function viewSwitch(page: Page) {
  return page.getByRole("radiogroup", { name: "Itinerary view", exact: true });
}

function proposalTabs(page: Page) {
  return page.getByRole("tablist", { name: "Proposal sections", exact: true });
}

async function expectSwitchBesideTabs(page: Page) {
  const tabs = await proposalTabs(page).boundingBox();
  const control = await viewSwitch(page).boundingBox();
  if (!tabs || !control) throw new Error("The proposal tabs and view switch must both be visible");
  expect(control.x).toBeGreaterThanOrEqual(tabs.x + tabs.width - 1);
  expect(Math.abs(control.y + control.height / 2 - tabs.y - tabs.height / 2)).toBeLessThan(5);
}

async function expectSimpleToolbarAligned(page: Page, includeViewSwitch: boolean) {
  const builder = page.getByRole("region", { name: "Proposal builder", exact: true });
  const history = builder.getByRole("group", { name: "Undo and redo", exact: true });
  const controls = [
    history.getByRole("button", { name: "Undo", exact: true }),
    history.getByRole("button", { name: "Redo", exact: true }),
    builder.getByRole("button", { name: "Settings", exact: true }),
  ];
  if (includeViewSwitch) controls.push(viewSwitch(page));
  const centers = await Promise.all(controls.map((control) => control.evaluate((element) => {
    const { y, height } = element.getBoundingClientRect();
    return y + height / 2;
  })));
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);
}

async function openModernServices(page: Page) {
  await proposalTabs(page).getByRole("tab", { name: "Services", exact: true }).click();
}

test("V6 shares a proposal and pricing across views without editing V4 or V5", async ({ page, context }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(workspace);

  const view = viewSwitch(page);
  const simple = view.getByRole("radio", { name: "Simple", exact: true });
  const modern = view.getByRole("radio", { name: "Modern", exact: true });
  const itinerary = proposalTabs(page).getByRole("tab", { name: "Itinerary", exact: true });
  const costing = proposalTabs(page).getByRole("tab", { name: "Costing", exact: true });
  await expect(simple).toBeChecked({ timeout: 25_000 });
  await expect(simple).toHaveText("");
  await expect(modern).toHaveText("");
  await expectSwitchBesideTabs(page);
  await expectSimpleToolbarAligned(page, true);
  const tripDays = await page.locator(".journey-day-row").count();
  expect(tripDays).toBeGreaterThan(1);
  const transportOptions = page.getByRole("radiogroup", { name: "Transport options", exact: true });
  const premiumTransport = transportOptions.getByRole("radio", { name: "Premium", exact: true });
  await premiumTransport.click();

  await page.locator("body").evaluate((body) => { body.dataset.originalDocument = "v6"; });
  await modern.click();
  await expect(modern).toBeChecked();
  await expect(itinerary).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("body")).toHaveAttribute("data-original-document", "v6");
  await expectSwitchBesideTabs(page);
  await expect(page.getByRole("navigation", { name: "Jump to a day", exact: true })).toHaveCount(0);
  await expect(page.locator(timelineDays)).toHaveCount(tripDays);

  const dayTwo = page.locator(timelineDays).nth(1);
  await dayTwo.getByRole("button", { name: /^Day title: / }).click();
  const title = dayTwo.getByRole("textbox", { name: "Day title", exact: true });
  await title.fill(dayTitle);
  await title.press("Enter");
  await expect(dayTwo.getByText(dayTitle, { exact: true })).toBeVisible();

  await openModernServices(page);
  const services = page.getByRole("tabpanel", { name: "Services", exact: true });
  await expect(services.getByRole("table")).toHaveCount(3);
  await expect(services.getByRole("table").nth(0)).toHaveAccessibleName("Trip accommodation");
  await expect(services.getByRole("table").nth(1)).toHaveAccessibleName("Trip transport");
  await expect(services.getByRole("table").nth(2)).toHaveAccessibleName("Trip supplements");
  await expect(premiumTransport).toBeChecked();
  await page.getByRole("button", { name: "Add supplement", exact: true }).click();
  const addSupplement = page.getByRole("dialog", { name: "Add supplement", exact: true });
  await addSupplement.getByRole("textbox", { name: "Name", exact: true }).fill(supplementName);
  await addSupplement.getByLabel("Supplier rate").fill("725");
  await addSupplement.getByRole("button", { name: "Add supplement", exact: true }).click();

  const supplements = page.getByRole("table", { name: "Trip supplements", exact: true });
  const pricedSupplement = supplements.getByRole("button", { name: `Edit supplier cost for ${supplementName}`, exact: true });
  await expect(pricedSupplement).toContainText("725");
  await itinerary.click();
  await page.getByRole("button", { name: `More for ${supplementName}`, exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit supplement", exact: true }).click();
  const editSupplement = page.getByRole("dialog", { name: "Edit supplement", exact: true });
  await expect(editSupplement.getByLabel("Supplier rate")).toHaveValue("725");
  await editSupplement.getByRole("button", { name: "Cancel", exact: true }).click();
  await simple.click();
  await expect(itinerary).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(dayTitle, { exact: true })).toBeVisible();
  await expect(pricedSupplement).toContainText("725");
  await expect(premiumTransport).toBeChecked();

  await costing.click();
  const costingOptions = page.getByRole("radiogroup", { name: "Costing options", exact: true });
  const premiumCosting = costingOptions.getByRole("radio", { name: "Premium", exact: true });
  await expect(premiumCosting).toBeChecked();
  await modern.click();
  await expect(costing).toHaveAttribute("aria-selected", "true");
  await expect(premiumCosting).toBeChecked();
  await expect(page.locator("body")).toHaveAttribute("data-original-document", "v6");

  await page.getByRole("button", { name: "Save proposal", exact: true }).click();
  await expect(page.getByText("Proposal saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(modern).toBeChecked({ timeout: 25_000 });
  await expect(costing).toHaveAttribute("aria-selected", "true");
  await openModernServices(page);
  await expect(pricedSupplement).toContainText("725");
  await simple.click();
  await expect(page.getByText(dayTitle, { exact: true })).toBeVisible();

  const earlier = await context.newPage();
  await earlier.goto("/proposal.html?version=al" + rajasthan);
  await expect(earlier.getByRole("table", { name: "Trip supplements", exact: true })).toBeVisible({ timeout: 25_000 });
  await expect(earlier.getByText(dayTitle, { exact: true })).toHaveCount(0);
  await expect(earlier.getByText(supplementName, { exact: true })).toHaveCount(0);
  await expect(viewSwitch(earlier)).toHaveCount(0);

  await earlier.goto("/proposal.html?version=ae&proposal=v4t-rajasthan&section=Itinerary");
  await expect(earlier.getByRole("tab", { name: "Itinerary", exact: true })).toHaveAttribute("aria-selected", "true", { timeout: 25_000 });
  await expect(earlier.locator(timelineDays).nth(1)).toBeVisible();
  await expect(earlier.getByText(dayTitle, { exact: true })).toHaveCount(0);
  await expect(viewSwitch(earlier)).toHaveCount(0);
});

test("V6 shares flight costing across views and arrangement options", async ({ page }) => {
  await page.goto(`${workspace}&builderView=modern`);
  const options = page.getByRole("radiogroup", { name: "Proposal options", exact: true });
  await options.getByRole("radio", { name: "Premium", exact: true }).click();
  const secondDay = page.locator(timelineDays).nth(1);
  await secondDay.getByRole("button", { name: "Add", exact: true }).click();
  await secondDay.getByRole("toolbar", { name: "Add to Day 2", exact: true }).getByRole("button", { name: "Add flight" }).click();
  const editor = page.getByRole("dialog", { name: "Add flight", exact: true });
  await expect(editor.getByRole("combobox", { name: "Date", exact: true })).toContainText("Day 2");
  await editor.getByRole("textbox", { name: "From", exact: true }).fill("Mumbai");
  await editor.getByRole("textbox", { name: "To", exact: true }).fill("Jaipur");
  await editor.getByRole("textbox", { name: "Airline and flight no." }).fill("IndiGo 6E 123");
  await editor.getByRole("spinbutton", { name: "Supplier cost", exact: true }).fill("5200");
  await editor.getByRole("button", { name: "Add flight", exact: true }).click();
  await expect(editor).toHaveCount(0);

  const transport = page.getByRole("table", { name: "Trip transport", exact: true });
  const flight = transport.getByRole("row").filter({ hasText: "Mumbai → Jaipur" });
  await expect(flight).toContainText("5,200");
  const transportOptions = page.getByRole("radiogroup", { name: "Transport options", exact: true });
  await expect(transportOptions.getByRole("radio", { name: "Premium", exact: true })).toBeChecked();
  await transportOptions.getByRole("radio", { name: "Standard", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Accommodation options", exact: true })
    .getByRole("radio", { name: "Standard", exact: true })).toBeChecked();
  await expect(flight).toContainText("5,200");
  await viewSwitch(page).getByRole("radio", { name: "Simple", exact: true }).click();
  const simpleFlight = page.getByRole("table", { name: "Trip transport", exact: true }).getByRole("row").filter({ hasText: "Mumbai → Jaipur" });
  await expect(simpleFlight).toContainText("5,200");

  await proposalTabs(page).getByRole("tab", { name: "Costing", exact: true }).click();
  await page.getByRole("tab", { name: "Transportation", exact: true }).click();
  const costing = page.getByRole("table", { name: "Transportation costing", exact: true });
  await expect(costing.getByRole("row").filter({ hasText: "Mumbai → Jaipur" })).toContainText("5,200");
});

test("V6 opens older Services links and saves flights beside ground transport", async ({ page }) => {
  await page.goto(`${workspace}&builderView=modern&tab=transport`);
  const services = proposalTabs(page).getByRole("tab", { name: "Services", exact: true });
  await expect(services).toHaveAttribute("aria-selected", "true", { timeout: 25_000 });
  await page.getByRole("button", { name: "Add transport", exact: true }).click();

  const editor = page.getByRole("dialog", { name: "Add transport", exact: true });
  const type = editor.getByRole("combobox", { name: "Transport type", exact: true });
  const leg = editor.getByRole("textbox", { name: "Route / leg", exact: true });
  await leg.fill("Jaipur hotel to Amber Fort");
  await type.click();
  await expect(page.getByRole("option")).toHaveText(["Private transfer", "Flight"]);
  await page.getByRole("option", { name: "Flight", exact: true }).click();
  await editor.getByRole("textbox", { name: "From", exact: true }).fill("Delhi");
  await editor.getByRole("textbox", { name: "To", exact: true }).fill("Jaipur");
  await editor.getByRole("spinbutton", { name: "Supplier cost", exact: true }).fill("8100");

  await type.click();
  await page.getByRole("option", { name: "Private transfer", exact: true }).click();
  await expect(leg).toHaveValue("Jaipur hotel to Amber Fort");
  await type.click();
  await page.getByRole("option", { name: "Flight", exact: true }).click();
  await expect(editor.getByRole("spinbutton", { name: "Supplier cost", exact: true })).toHaveValue("8100");
  await editor.getByRole("button", { name: "Add flight", exact: true }).click();

  await expect(services).toHaveAttribute("aria-selected", "true");
  const transport = page.getByRole("table", { name: "Trip transport", exact: true });
  await expect(transport.getByRole("row").filter({ hasText: "Delhi → Jaipur" })).toContainText("8,100");
  await expect(transport.getByRole("row").filter({ hasText: "Private transfer" }).first()).toBeVisible();
  await page.reload();
  await expect(services).toHaveAttribute("aria-selected", "true", { timeout: 25_000 });
});

test("V6 carries hotel room assignments and supplier rates from Modern to Simple", async ({ page }) => {
  await page.goto(`${workspace}&builderView=modern`);
  await openModernServices(page);

  const accommodation = page.getByRole("table", { name: "Trip accommodation", exact: true });
  const openHotel = accommodation.getByRole("button", { name: "Edit accommodation for Samode Haveli", exact: true });
  await openHotel.click();
  const hotel = page.getByRole("dialog", { name: "Hotel details", exact: true });
  const toggle = hotel.getByRole("button", { name: "Edit room assignments", exact: true });
  await toggle.click();
  const rooms = hotel.getByRole("region", { name: "Room assignments", exact: true });
  const roomType = rooms.getByRole("combobox", { name: "Room type", exact: true });
  const newType = (await roomType.innerText()).trim() === "Standard" ? "Deluxe" : "Standard";
  await roomType.click();
  await page.getByRole("option", { name: newType, exact: true }).click();
  const rate = hotel.getByRole("spinbutton", { name: "Total supplier cost for this stay", exact: true });
  await rate.fill("16700");
  await hotel.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(hotel).toHaveCount(0);

  await viewSwitch(page).getByRole("radio", { name: "Simple", exact: true }).click();
  await openHotel.click();
  await expect(rate).toHaveValue("16700");
  await toggle.click();
  await expect(roomType).toHaveText(newType);
});

test("V6 view controls remain available by keyboard on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(workspace);

  const view = viewSwitch(page);
  const simple = view.getByRole("radio", { name: "Simple", exact: true });
  const modern = view.getByRole("radio", { name: "Modern", exact: true });
  await expect(simple).toBeChecked({ timeout: 25_000 });
  const tabs = proposalTabs(page);
  const expectTabRow = async (names: string[]) => {
    const items = tabs.getByRole("tab");
    await expect(items).toHaveText(names);
    await expect(items.locator("svg")).toHaveCount(names.length);
    await expect(page.getByRole("button", { name: /^More sections:/ })).toHaveCount(0);
    expect(await tabs.evaluate((list) => list.scrollWidth > list.clientWidth)).toBe(true);
    expect(await items.evaluateAll((buttons) => new Set(buttons.map((el) => el.getBoundingClientRect().top)).size)).toBe(1);
  };
  await expectTabRow(["Overview", "Itinerary", "Proposal content", "Costing", "Preview", "Activity"]);
  await expectSwitchBesideTabs(page);
  await expectSimpleToolbarAligned(page, false);
  await simple.press("ArrowRight");
  await expect(modern).toBeChecked();
  await expect(modern).toBeFocused();
  await expect(page.locator(timelineDays).nth(1)).toBeVisible();
  await expectTabRow(["Overview", "Itinerary", "Services", "Costing", "Inclusions & terms", "Preview", "Activity"]);
  await expectSwitchBesideTabs(page);
  const activity = tabs.getByRole("tab", { name: "Activity", exact: true });
  await tabs.getByRole("tab", { name: "Itinerary", exact: true }).press("End");
  await expect(activity).toBeFocused();
  await expect(activity).toHaveAttribute("aria-selected", "true");
  await expect(activity).toBeInViewport();
  await activity.press("Home");
  await expect(tabs.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true");
  await tabs.getByRole("tab", { name: "Overview", exact: true }).press("ArrowRight");
  await modern.press("ArrowLeft");
  await expect(simple).toBeChecked();
  await expect(page.getByRole("heading", { name: "Day-by-day itinerary", exact: true })).toBeVisible();
});
