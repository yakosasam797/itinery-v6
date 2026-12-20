import { expect, test } from "@playwright/test";

const proposal = "/proposal.html?version=al&proposal=v5g-across-rajasthan&journeyLayout=editable-worksheet";

for (const width of [1440, 390]) {
  test(`Add transport offers Flight in the same form and shares its price at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 740 : 960 });
    await page.goto(`${proposal}&section=Itinerary`);

    const transport = page.getByRole("table", { name: "Trip transport" });
    const options = page.getByRole("radiogroup", { name: "Transport options" });
    const chooseOption = (name: string) => options.getByRole("radio", { name, exact: true }).click();
    await chooseOption("Premium");
    await expect(page.getByRole("button", { name: "Add flight", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Add transport", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Add transport", exact: true });
    const type = editor.getByRole("combobox", { name: "Transport type", exact: true });
    const chooseType = async (name: string) => {
      await type.click();
      await expect(page.getByRole("option")).toHaveText(["Private transfer", "Flight"]);
      await page.getByRole("option", { name, exact: true }).click();
      await expect(type).toBeFocused();
    };
    const roadRoute = editor.getByRole("textbox", { name: "Route / leg", exact: true });
    await roadRoute.fill("Jaipur hotel to Amber Fort");
    await editor.evaluate((dialog) => { dialog.dataset.transportDialog = "original"; });
    await chooseType("Flight");
    await expect(editor).toHaveAttribute("data-transport-dialog", "original");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(roadRoute).toHaveCount(0);
    await expect(editor.getByRole("searchbox")).toHaveCount(0);

    const from = editor.getByRole("textbox", { name: "From", exact: true });
    await from.fill("Mumbai");
    await editor.getByRole("textbox", { name: "To", exact: true }).fill("Jaipur");
    await editor.getByRole("textbox", { name: "Airline and flight no." }).fill("IndiGo 6E 123");
    await editor.getByRole("spinbutton", { name: "Supplier cost", exact: true }).fill("5200");
    await chooseType("Private transfer");
    await expect(roadRoute).toHaveValue("Jaipur hotel to Amber Fort");
    await chooseType("Flight");
    await expect(from).toHaveValue("Mumbai");
    await editor.getByRole("button", { name: "Add flight", exact: true }).click();
    await expect(editor).toHaveCount(0);

    const flight = transport.getByRole("row").filter({ hasText: "Mumbai → Jaipur" });
    await expect(flight).toContainText("IndiGo 6E 123");
    await expect(flight).toContainText("5,200");
    await chooseOption("Standard");
    await expect(flight).toContainText("5,200");

    await page.getByRole("tab", { name: "Costing", exact: true }).click();
    await page.getByRole("tab", { name: "Transportation", exact: true }).click();
    const costingFlight = page.getByRole("table", { name: "Transportation costing" }).getByRole("row").filter({ hasText: "Mumbai → Jaipur" });
    await expect(costingFlight.getByRole("cell", { name: /^(Transport type )?Flight$/ })).toBeVisible();
    await expect(costingFlight).toContainText("5,200");
  });
}

test("Transport rates uses the planned transfer and keeps the existing fare editable", async ({ page }) => {
  await page.goto(`${proposal}&section=Costing`);
  await page.getByRole("tab", { name: "Transportation", exact: true }).click();
  const table = page.getByRole("table", { name: "Transportation costing", exact: true });
  const route = "Jaipur International Airport → Hotel in Jaipur";
  const pickup = table.getByRole("row").filter({ hasText: route });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Route / leg", "Transport type", "Vehicle / service", "Travel dates", "Units", "Rate", "Total cost", "Actions",
  ]);
  await expect(pickup.getByRole("cell").first()).toHaveText(route);
  await expect(pickup.getByRole("cell", { name: "Private transfer", exact: true })).toBeVisible();
  await expect(pickup.getByRole("cell", { name: "Toyota Innova Crysta", exact: true })).toBeVisible();
  await expect(pickup.getByRole("cell", { name: "6 Feb 2027", exact: true })).toBeVisible();
  const opener = page.getByRole("button", { name: "Cost details for Jaipur airport pickup", exact: true });
  await opener.click();

  const rates = page.getByRole("dialog", { name: "Transport rates", exact: true });
  const itinerary = rates.getByLabel("Itinerary transport", { exact: true });
  await expect(itinerary).toContainText("Private transfer");
  await expect(itinerary).toContainText("Jaipur International Airport → Hotel in Jaipur");
  await expect(itinerary).toContainText("2 × Toyota Innova Crysta");
  await expect(itinerary).toContainText("6 Feb 2027");
  const billing = rates.getByRole("combobox", { name: "Billing method", exact: true });
  await expect(billing).toContainText("Fixed fare per vehicle");
  await expect(rates.getByRole("textbox", { name: "Pickup point", includeHidden: true })).toHaveCount(0);

  const fare = rates.getByRole("spinbutton", { name: "Fare per vehicle", exact: true });
  await expect(fare).toHaveValue("1800");
  await expect(rates.getByRole("textbox", { name: "Currency code", exact: true })).toBeHidden();

  await rates.getByRole("button", { name: "Request quote", exact: true }).click();
  const request = rates.getByRole("document", { name: "Vendor request" });
  await expect(request).toContainText("Transport type · Private transfer");
  await expect(request).toContainText("Route · Jaipur International Airport → Hotel in Jaipur");
  await expect(request).not.toContainText("1,800");
  await rates.getByRole("button", { name: "Close quote request" }).click();
  await fare.fill("2000");
  await rates.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(rates.getByRole("status").filter({ hasText: "Cost saved" })).toBeVisible();
  await rates.getByRole("button", { name: "Close", exact: true }).click();
  await expect(opener).toBeFocused();
  await expect(pickup).toContainText("4,400");
});

test("an existing train leg keeps its details and cost after the picker changes", async ({ page }) => {
  await page.goto(`${proposal}&section=Itinerary`);
  const transport = page.getByRole("table", { name: "Trip transport" });
  const transportOptions = page.getByRole("radiogroup", { name: "Transport options" });

  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add transport", exact: true });
  await editor.getByRole("combobox", { name: "Transport type", exact: true }).click();
  await expect(page.getByRole("option")).toHaveText(["Private transfer", "Flight"]);
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();

  await page.evaluate(async () => {
    const exampleModule = "/src/proposal/route-first/across-rajasthan-example.ts";
    const arrangementsModule = "/src/proposal/route-first/journey/arrangement-model.ts";
    const storageModule = "/src/proposal/route-first/draft-storage.ts";
    const [{ withAcrossRajasthanFamilyTrip }, { saveTransportWorksheet }, { readRouteFirstDraft, writeRouteFirstDraft }] =
      await Promise.all([import(exampleModule), import(arrangementsModule), import(storageModule)]);
    const storageKey = "parya.proposals.route-first.practical-itinerary.v1";
    const previous = await readRouteFirstDraft(storageKey);
    const records = withAcrossRajasthanFamilyTrip(JSON.parse(previous ?? "[]"));
    const updated = records.map((record: { id: string; days: Array<{ id: string }> }) =>
      record.id === "v5g-across-rajasthan" ? saveTransportWorksheet(record, "premium", {
        dayId: record.days[0].id, route: "Jaipur → Delhi via Alwar", vehicle: "Shatabdi Express", units: 1, mode: "train",
      }) : record);
    if (!await writeRouteFirstDraft(storageKey, previous, JSON.stringify(updated))) throw new Error("Could not seed the saved train leg.");
  });
  await page.reload();
  await transportOptions.getByRole("radio", { name: "Premium", exact: true }).click();
  await expect(transport.getByText("Shatabdi Express", { exact: true })).toBeVisible();
  await transport.getByRole("button", { name: "Actions for Train", exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit transport", exact: true }).click();
  const existing = page.getByRole("dialog", { name: "Edit transport", exact: true });
  const existingType = existing.getByRole("textbox", { name: "Transport type", exact: true });
  await expect(existingType).toHaveValue("Train");
  await expect(existingType).toHaveAttribute("readonly", "");
  await existing.getByRole("button", { name: "Save changes", exact: true }).click();

  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  await page.getByRole("tab", { name: "Transportation", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Costing options" }).getByRole("radio", { name: "Premium", exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Enter rate for Train", exact: true }).click();
  const rates = page.getByRole("dialog", { name: "Transport rates", exact: true });
  const itinerary = rates.getByLabel("Itinerary transport", { exact: true });
  await expect(itinerary).toContainText("Train");
  await expect(itinerary).toContainText("Shatabdi Express");
  await rates.getByRole("button", { name: "Request quote", exact: true }).click();
  await expect(rates.getByRole("document", { name: "Vendor request" })).toContainText("Route · Jaipur → Delhi via Alwar");
  await rates.getByRole("button", { name: "Close quote request", exact: true }).click();
  await expect(rates.getByRole("combobox")).toHaveCount(0);
  await rates.getByRole("spinbutton", { name: "Supplier cost", exact: true }).fill("0");
  await rates.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(rates.getByRole("status").filter({ hasText: "Cost saved" })).toBeVisible();
  await rates.getByRole("button", { name: "Close", exact: true }).click();

  await page.getByRole("tab", { name: "Itinerary", exact: true }).click();
  await expect(transport.getByRole("button", { name: "Edit supplier cost for Train", exact: true })).toContainText("0");
  await transportOptions.getByRole("radio", { name: "Standard", exact: true }).click();
  await expect(transport.getByText("Shatabdi Express", { exact: true })).toHaveCount(0);
});

test("per-kilometre rates keep distance limits and fees available without crowding the rate form", async ({ page }) => {
  await page.goto(`${proposal}&section=Costing`);
  await page.getByRole("tab", { name: "Transportation", exact: true }).click();
  const leg = page.getByRole("row").filter({ hasText: "Hotels in Pushkar → Hotel in Udaipur via Jodhpur and Ranakpur" });
  await leg.getByRole("button", { name: /Cost details for/ }).click();

  const rates = page.getByRole("dialog", { name: "Transport rates", exact: true });
  const billing = rates.getByRole("combobox", { name: "Billing method", exact: true });
  const fare = rates.getByRole("spinbutton", { name: "Rate per kilometre", exact: true });
  const hireDays = rates.getByRole("spinbutton", { name: "Hire days", exact: true });
  await expect(billing).toContainText("Per kilometre");
  await expect(fare).toHaveValue("24");
  await expect(rates.getByRole("spinbutton", { name: "Trip km per vehicle", exact: true })).toHaveValue("565");
  await expect(hireDays).toBeHidden();
  await expect(rates.getByRole("group", { name: "Transport charges", exact: true })).toBeHidden();
  await expect(rates.getByText("42,900", { exact: false })).toBeVisible();

  await billing.click();
  await page.getByRole("option", { name: "Daily hire per vehicle", exact: true }).click();
  await rates.getByText("Adjustments", { exact: true }).click();
  await expect(hireDays).toHaveValue("3");
  await billing.click();
  await page.getByRole("option", { name: "Per kilometre", exact: true }).click();
  await expect(fare).toHaveValue("24");
  await expect(rates.getByText("42,900", { exact: false })).toBeVisible();

  await rates.getByText("Adjustments", { exact: true }).click();
  await expect(hireDays).toHaveValue("3");
  await hireDays.fill("");
  await rates.getByText("Adjustments", { exact: true }).click();
  await rates.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(hireDays).toBeFocused();
  await hireDays.fill("3");
  await rates.getByText("Adjustments", { exact: true }).click();
  await fare.fill("25");
  await expect(rates.getByText("44,400", { exact: false })).toBeVisible();
  await rates.getByText("Supplier total", { exact: true }).click();
  await expect(rates.getByRole("group", { name: "Transport charges", exact: true })).toContainText("750 km per vehicle");
  await rates.getByRole("button", { name: "Save cost", exact: true }).click();
  await rates.getByRole("button", { name: "Close", exact: true }).click();
  await expect(leg).toContainText("44,400");
});
