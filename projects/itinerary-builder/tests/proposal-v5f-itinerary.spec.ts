import { expect, test } from "@playwright/test";

const v5f = "/proposal.html?version=ag&proposal=v4t-rajasthan&section=Itinerary";

test.beforeEach(async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(v5f);
  await expect(page.getByRole("heading", { name: "Across Rajasthan, from forts to lakes", level: 1 })).toBeVisible({ timeout: 30_000 });
});

test("a new route keeps its save actions on the route panel surface", async ({ page }) => {
  const id = "route-footer-check";
  await page.addInitScript((proposalId) => {
    sessionStorage.setItem(`parya.route-first.handoff.${proposalId}`, JSON.stringify({ id: proposalId,
      queryId: "route-footer-query", manualDays: true, request: {
        leadName: "Test Traveller", phone: "9000000000", email: "traveller@example.test", destination: "Kerala", startingLocation: "Kochi",
        adults: "2", infants: "0", childAges: [], rooms: "1", adultExtraBeds: "0", childExtraBeds: "0", childrenWithoutBed: "0",
        vehicles: "", assignee: "", startDate: "2027-02-06", endDate: "2027-02-10",
      },
    }));
  }, id);
  await page.goto(`/proposal.html?version=ag&proposal=${id}&section=Itinerary`);
  const footer = page.locator(".route-first-editor-footer");
  await expect(footer.getByRole("button", { name: "Save route", exact: true })).toBeVisible();
  await expect(footer.locator(".pt-form-footer")).toHaveCSS("box-shadow", "none");
  await footer.getByRole("button", { name: "Finish later", exact: true }).click();
  await expect(page.getByText("Route draft saved.", { exact: true })).toBeVisible();
});

test("adds a transport leg with two vehicle types from its modal", async ({ page }) => {
  const transport = page.getByRole("region", { name: "Transport", exact: true });
  await transport.getByRole("button", { name: "Add transport", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Add transport", exact: true });
  await modal.getByRole("textbox", { name: "Route / leg" }).fill("Hotel pickup → Jaipur station");
  await modal.getByRole("spinbutton", { name: "Sedan units" }).fill("1");
  await modal.getByRole("spinbutton", { name: "Toyota Innova Crysta units" }).fill("2");
  await modal.getByRole("button", { name: "Add transport", exact: true }).click();
  const row = transport.getByRole("row").filter({ hasText: "Hotel pickup → Jaipur station" });
  await expect(row.getByRole("button", { name: /^Edit vehicle name/ })).toContainText("1 × Sedan");
  await expect(row.getByRole("button", { name: /^Edit vehicle name/ })).toContainText("2 × Toyota Innova Crysta");
  await expect(row.getByRole("button", { name: /^Edit units/ })).toHaveText("3");
});

test("V5 F stacks the itinerary and keeps proposal content, costing and preview in their own tabs", async ({ page }) => {
  const tabs = page.getByRole("tablist", { name: "Proposal sections" });
  const options = page.getByRole("group", { name: "Itinerary options" });
  const settings = page.locator(".jb-navrow").getByRole("button", { name: "Settings" });
  const [tierBox, settingsBox] = await Promise.all([options.boundingBox(), settings.boundingBox()]);
  expect(tierBox && settingsBox && tierBox.x + tierBox.width <= settingsBox.x && Math.abs(tierBox.y - settingsBox.y) <= 2).toBe(true);
  const work = page.getByRole("tabpanel");
  const sections = ["Day-by-day itinerary", "Accommodation", "Transport", "Supplements"];
  for (const section of sections) await expect(work.getByRole("region", { name: section, exact: true })).toBeVisible();
  const sectionOrder = await work.getByRole("heading").allTextContents();
  expect(sectionOrder.filter((heading) => sections.includes(heading))).toEqual(sections);
  for (const name of ["Accommodation", "Transport", "Extras", "Supplements", "Inclusions", "Exclusions"]) {
    await expect(tabs.getByRole("tab", { name, exact: true })).toHaveCount(0);
  }

  await tabs.getByRole("tab", { name: "Proposal content", exact: true }).click();
  const content = work.getByRole("region", { name: "Proposal content", exact: true }).first();
  const policies = ["Inclusions", "Exclusions", "Terms and conditions", "Important notes", "Cancellation policy", "Payment terms"];
  const policyOrder = await content.getByRole("heading").allTextContents();
  expect(policyOrder.filter((heading) => policies.includes(heading))).toEqual(policies);
  await expect(content.getByRole("heading", { name: "Bank details", exact: true })).toHaveCount(0);
  await expect(content.getByRole("button", { name: "Add bank details", exact: true })).toHaveCount(0);
  await content.getByRole("button", { name: "Add cancellation policy", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add cancellation policy", exact: true });
  await editor.getByRole("textbox", { name: "Cancellation policy" }).fill("Contact the agency to review the applicable cancellation fees.");
  await editor.getByRole("button", { name: "Add to proposal" }).click();
  await expect(content.getByText("Contact the agency to review the applicable cancellation fees.")).toBeVisible();

  const paymentTerm = "Quote the proposal reference when making a payment.";
  await content.getByRole("button", { name: "Add payment term", exact: true }).click();
  const paymentEditor = page.getByRole("dialog", { name: "Add payment term", exact: true });
  await paymentEditor.getByRole("textbox", { name: "Items to add" }).fill(paymentTerm);
  await paymentEditor.getByRole("button", { name: "Add payment term", exact: true }).click();
  await expect(content.getByText(paymentTerm, { exact: true })).toBeVisible();

  await tabs.getByRole("tab", { name: "Costing", exact: true }).click();
  await expect(work.getByRole("region", { name: "Proposal costing" })).toBeVisible();
  await expect(page.locator(".jb-navrow").getByRole("group", { name: "Costing options" })).toContainText("Standard");
  await expect(tabs.getByRole("tab", { name: "Preview", exact: true })).toBeVisible();
  await tabs.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = page.locator(".journey-preview-document");
  await expect(preview.getByText("Cancellation policy", { exact: true })).toBeVisible();
  const bookingTerms = preview.locator("details").filter({ has: page.getByText("Cancellation and terms", { exact: true }) });
  await bookingTerms.locator("summary").click();
  await expect(bookingTerms.getByText(paymentTerm)).toBeVisible();
  await expect(bookingTerms.getByRole("link", { name: "How you'll pay" })).toHaveAttribute("href", "#payments");
  await expect(preview.getByText("Bank details", { exact: true })).toHaveCount(0);
});

test.describe("tier controls at phone width", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the option switch stays beside Settings and can select a second option", async ({ page }) => {
    const navigation = page.locator(".jb-navrow");
    const options = navigation.getByRole("group", { name: "Itinerary options" });
    const settings = navigation.getByRole("button", { name: "Settings" });
    const manage = options.getByRole("button", { name: "Manage options" });
    await expect(options).toContainText("Standard");
    await expect(options.getByRole("button", { name: "Undo", exact: true })).toBeInViewport();
    await expect(options.getByRole("button", { name: "Redo", exact: true })).toBeInViewport();
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(1);
    const [addBox, settingsBox] = await Promise.all([manage.boundingBox(), settings.boundingBox()]);
    expect(addBox && settingsBox && addBox.x < settingsBox.x && Math.abs(addBox.y - settingsBox.y) <= 2).toBe(true);

    await manage.click();
    await page.getByRole("dialog", { name: "Manage options" }).getByRole("button", { name: "Add option" }).click();
    const creation = page.getByRole("dialog", { name: "Add option" });
    await creation.getByRole("textbox", { name: "New option name" }).fill("Premium");
    await creation.getByRole("button", { name: "Add option" }).click();
    await page.getByRole("dialog", { name: "Manage options" }).getByRole("button", { name: "Done" }).click();
    const premium = options.getByRole("radio", { name: "Premium", exact: true });
    const standard = options.getByRole("radio", { name: "Standard", exact: true });
    await expect(premium).toBeChecked();
    await expect(premium).toBeInViewport({ ratio: 1 });
    await expect(standard).toBeInViewport({ ratio: 1 });
    await standard.click();
    await expect(standard).toBeChecked();
    await expect(settings).toBeInViewport();
  });
});

test("Standard can become Comfort and a saved supplement stays with Premium", async ({ page }) => {
  const options = page.getByRole("group", { name: "Itinerary options" });
  const supplements = page.getByRole("region", { name: "Supplements", exact: true });
  await expect(options.getByText("Standard", { exact: true })).toBeVisible();
  await expect(options.getByText(/Comfort|Premium/)).toHaveCount(0);
  await options.getByRole("button", { name: "Manage options" }).click();
  const manager = page.getByRole("dialog", { name: "Manage options" });
  const standard = manager.getByRole("textbox", { name: "Option 1 name" });
  await standard.fill("Comfort");
  await standard.press("Enter");
  await manager.getByRole("button", { name: "Add option" }).click();
  const creation = page.getByRole("dialog", { name: "Add option" });
  await expect(creation.getByRole("textbox", { name: "Name the current trip" })).toHaveValue("Comfort");
  await creation.getByRole("textbox", { name: "New option name" }).fill("Premium");
  await creation.getByRole("button", { name: "Add option" }).click();
  await page.getByRole("dialog", { name: "Manage options" }).getByRole("button", { name: "Done" }).click();

  const premium = options.getByRole("radio", { name: "Premium", exact: true });
  const comfort = options.getByRole("radio", { name: "Comfort", exact: true });
  await expect(premium).toBeChecked();
  await supplements.getByRole("button", { name: "Add supplement" }).click();
  const add = page.getByRole("dialog", { name: "Add supplement" });
  await add.getByRole("textbox", { name: "Name", exact: true }).fill("Premium museum admission");
  await add.getByLabel("Supplier rate").fill("1500");
  await add.getByRole("button", { name: "Add supplement" }).click();
  const saved = supplements.getByRole("row", { name: /Premium museum admission/ });
  await expect(saved).toContainText("Costed");
  await options.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(saved).toHaveCount(0);
  await options.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(saved).toBeVisible();
  await comfort.click();
  await expect(saved).toHaveCount(0);
  await premium.click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(premium).toBeChecked({ timeout: 15_000 });
  await expect(saved).toBeVisible();

  await page.goto("/proposal.html?version=af&proposal=v4t-rajasthan&section=Itinerary&journeyLayout=editable-worksheet");
  const tabs = page.getByRole("tablist", { name: "Proposal sections" });
  await tabs.getByRole("tab", { name: "Extras", exact: true }).click();
  await expect(page.getByText("Premium museum admission")).toHaveCount(0);
});

for (const width of [1440, 390]) {
  test.describe(`Transport cells at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, actionTimeout: 10_000 });

    test("route and vehicle editors leave the worksheet row in place", async ({ page }) => {
      const transport = page.getByRole("region", { name: "Transport", exact: true });
      const route = transport.getByRole("button", { name: /^Edit route \/ leg for / }).first();
      const row = page.locator(".journey-worksheet [role='row']:has([data-worksheet-column='route'])").first();
      await route.scrollIntoViewIfNeeded();
      const height = await row.evaluate((element) => element.getBoundingClientRect().height);
      const initial = await route.innerText();
      await route.click();
      const routeEditor = page.getByRole("dialog", { name: "Edit route / leg", exact: true });
      const routeInput = routeEditor.getByRole("textbox", { name: "Route / leg" });
      await expect(routeInput).toBeFocused();
      expect(await row.evaluate((element) => element.getBoundingClientRect().height)).toBe(height);
      await routeInput.fill("Unsaved transfer");
      await page.keyboard.press("Escape");
      await expect(route).toBeFocused();
      await expect(route).toHaveText(initial);

      await route.click();
      await routeInput.fill("Jaipur airport to city hotel");
      await routeEditor.getByRole("button", { name: "Apply" }).click();
      const updated = transport.getByRole("button", { name: /^Edit route \/ leg for / }).filter({ hasText: "Jaipur airport to city hotel" });
      await expect(updated).toBeFocused();
      const updatedRow = updated.locator("xpath=ancestor::*[@role='row']");
      const vehicle = updatedRow.getByRole("button", { name: /^Edit vehicle name for / });
      const initialVehicle = await vehicle.innerText();
      const units = updatedRow.getByRole("button", { name: /^Edit units for / });
      const initialUnits = Number(await units.innerText());
      await vehicle.click();
      const vehicleEditor = page.getByRole("dialog", { name: "Choose vehicles", exact: true });
      const vehicleSearch = vehicleEditor.getByRole("searchbox", { name: "Search vehicles" });
      const innovaUnits = vehicleEditor.getByRole("spinbutton", { name: `${initialVehicle} units`, exact: true });
      const sedanUnits = vehicleEditor.getByRole("spinbutton", { name: "Sedan units", exact: true });
      await expect(vehicleSearch).toBeFocused();
      await expect(vehicleSearch).toHaveCSS("outline-style", "none");
      await expect(innovaUnits).toHaveValue(String(initialUnits));
      await expect(sedanUnits).toHaveValue("0");
      await expect(vehicleEditor.locator("img")).toHaveCount(5);
      await vehicleSearch.fill("zebra");
      await expect(vehicleEditor.getByText("No vehicles found", { exact: true })).toBeVisible();
      await expect(vehicleEditor.getByRole("button", { name: "Apply" })).toBeEnabled();
      await vehicleSearch.fill("sedan");
      await expect(vehicleEditor.getByRole("spinbutton")).toHaveCount(1);
      await vehicleEditor.getByRole("button", { name: "More Sedan", exact: true }).click();
      await vehicleEditor.getByRole("button", { name: "Apply" }).click();
      await expect(vehicle).toBeFocused();
      await expect(vehicle).toContainText("1 × Sedan");
      await expect(vehicle).toContainText(`${initialUnits} × ${initialVehicle}`);
      await expect(units).toHaveText(String(initialUnits + 1));

      await units.click();
      await expect(innovaUnits).toHaveValue(String(initialUnits));
      await expect(sedanUnits).toHaveValue("1");
      await vehicleEditor.getByRole("button", { name: `More ${initialVehicle}`, exact: true }).click();
      await vehicleEditor.getByRole("button", { name: "Apply" }).click();
      await expect(units).toHaveText(String(initialUnits + 2));

      await vehicle.click();
      await expect(innovaUnits).toHaveValue(String(initialUnits + 1));
      await expect(sedanUnits).toHaveValue("1");
      await vehicleSearch.fill("Private hybrid");
      await vehicleEditor.getByRole("button", { name: "Enter a custom vehicle" }).click();
      await expect(vehicleEditor.getByRole("textbox", { name: "Vehicle name" })).toHaveValue("Private hybrid");
      await vehicleEditor.getByRole("button", { name: "Add vehicle", exact: true }).click();
      await expect(vehicleEditor.getByRole("spinbutton", { name: "Private hybrid units" })).toHaveValue("1");
      await vehicleEditor.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(vehicle).toBeFocused();
      await expect(vehicle).toContainText("1 × Sedan");
      await expect(vehicle).not.toContainText("Private hybrid");
      await expect(units).toHaveText(String(initialUnits + 2));
      await page.reload();
      await expect(updated).toBeVisible({ timeout: 30_000 });
      await expect(vehicle).toContainText("1 × Sedan");
      await expect(vehicle).toContainText(`${initialUnits + 1} × ${initialVehicle}`);
      await expect(units).toHaveText(String(initialUnits + 2));

      await units.click();
      await vehicleEditor.getByRole("button", { name: "Fewer Sedan", exact: true }).click();
      await vehicleEditor.getByRole("button", { name: "Apply" }).click();
      await expect(vehicle).toHaveText(initialVehicle);
      await expect(units).toHaveText(String(initialUnits + 1));
      await units.click();
      await expect(page.getByRole("dialog", { name: "Units", exact: true }).getByRole("spinbutton", { name: "Units" }))
        .toHaveValue(String(initialUnits + 1));
    });
  });
}
