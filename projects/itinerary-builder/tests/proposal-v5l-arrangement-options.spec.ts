import { expect, test } from "@playwright/test";

test("V5 L keeps the two staff switches in sync and shares supplements with a blank arrangement option", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/proposal.html?version=al&proposal=v5g-across-rajasthan&section=Itinerary");

  const accommodation = page.getByRole("table", { name: "Trip accommodation" });
  const transport = page.getByRole("table", { name: "Trip transport" });
  const supplements = page.getByRole("table", { name: "Trip supplements" });
  const staysOptions = page.getByRole("radiogroup", { name: "Accommodation options" });
  const transportOptions = page.getByRole("radiogroup", { name: "Transport options" });
  const stayChoice = (name: string) => staysOptions.getByRole("radio", { name, exact: true });
  const transportChoice = (name: string) => transportOptions.getByRole("radio", { name, exact: true });

  await expect(accommodation).toBeVisible({ timeout: 25000 });
  await expect(stayChoice("Standard")).toBeChecked();
  await expect(transportChoice("Standard")).toBeChecked();
  await expect(page.locator(".journey-unified-options")).toHaveCount(0);
  const standardStays = await accommodation.innerText();
  const standardTransport = await transport.innerText();
  await transportChoice("Premium").click();
  await expect(stayChoice("Premium")).toBeChecked();
  await expect(transportChoice("Premium")).toBeFocused();
  expect(await accommodation.innerText()).not.toBe(standardStays);
  expect(await transport.innerText()).not.toBe(standardTransport);

  await page.getByRole("button", { name: "Add supplement", exact: true }).click();
  const supplement = page.getByRole("dialog", { name: "Add supplement", exact: true });
  await supplement.getByRole("textbox", { name: "Name", exact: true }).fill("Shared entry permit");
  await supplement.getByLabel("Supplier rate").fill("450");
  await supplement.getByRole("button", { name: "Add supplement", exact: true }).click();
  const permit = supplements.getByRole("row").filter({ hasText: "Shared entry permit" });
  const editCost = permit.getByRole("button", { name: "Edit supplier cost for Shared entry permit", exact: true });
  await expect(editCost).toContainText("450");
  await editCost.click();
  const supplementCost = page.getByRole("dialog", { name: "Supplement cost", exact: true });
  await supplementCost.getByLabel("Supplier rate").fill("600");
  await supplementCost.getByRole("button", { name: "Save cost", exact: true }).click();
  await expect(editCost).toHaveText("₹600");
  await expect(editCost).toBeFocused();

  await permit.getByRole("button", { name: "Edit day for Shared entry permit", exact: true }).click();
  const editSupplement = page.getByRole("dialog", { name: "Edit supplement", exact: true });
  await editSupplement.getByRole("combobox", { name: "Day", exact: true }).click();
  await page.getByRole("option", { name: /^Day 2 ·/ }).click();
  await editSupplement.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(permit).toContainText("Day 2 · Jaipur");
  await expect(editCost).toContainText("600");

  await page.getByRole("button", { name: "Manage accommodation options", exact: true }).click();
  const manage = page.getByRole("dialog", { name: "Manage options", exact: true });
  await manage.getByRole("button", { name: "Add option", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Add option", exact: true });
  await create.getByRole("textbox", { name: "New option name", exact: true }).fill("Family choice");
  await create.getByRole("combobox", { name: "Copy from", exact: true }).click();
  await page.getByRole("option", { name: "No stays or transfers", exact: true }).click();
  await create.getByRole("button", { name: "Add option", exact: true }).click();
  await manage.getByRole("button", { name: "Done", exact: true }).click();

  await expect(stayChoice("Family choice")).toBeChecked();
  await expect(transportChoice("Family choice")).toBeChecked();
  await expect(accommodation.getByRole("button", { name: "Add accommodation", exact: true }).first()).toBeVisible();
  await expect(transport.getByText("Toyota Innova Crysta", { exact: true })).toHaveCount(0);
  await expect(editCost).toContainText("600");

  await stayChoice("Standard").click();
  await expect(transportChoice("Standard")).toBeChecked();
  await expect(accommodation).toHaveText(standardStays, { useInnerText: true });
  await expect(transport).toHaveText(standardTransport, { useInnerText: true });
  await expect(editCost).toContainText("600");

  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Costing options" }).getByRole("radio", { name: "Standard", exact: true })).toBeChecked();
  await expect(page.getByRole("radiogroup", { name: "Proposal options" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Manage options", exact: true })).toHaveCount(0);
});

for (const width of [1440, 390]) {
  test(`V5 L keeps tier selection in the accommodation and transportation tab row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 920 });
    await page.goto("/proposal.html?version=al&proposal=v5g-across-rajasthan&section=Costing");

    const proposalTabs = page.getByRole("tablist", { name: "Proposal sections", exact: true });
    const costingTabs = page.getByRole("tablist", { name: "Costing categories", exact: true });
    const optionGroup = page.getByRole("radiogroup", { name: "Costing options", exact: true });
    const option = (name: string) => optionGroup.getByRole("radio", { name, exact: true });
    const category = (name: string) => costingTabs.getByRole("tab", { name, exact: true });
    const accommodation = page.getByRole("tabpanel", { name: "Accommodation", exact: true });

    await expect(proposalTabs.getByRole("tab", { name: "Costing", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Costing sheet", exact: true })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Current pricing option" })).toHaveCount(0);
    await expect(option("Standard")).toBeChecked();
    const tabsBox = await costingTabs.boundingBox();
    const optionsBox = await optionGroup.boundingBox();
    expect(tabsBox).not.toBeNull();
    expect(optionsBox).not.toBeNull();
    const summaryJump = page.getByRole("button", { name: "Jump to price summary", exact: true });
    if (width === 390) {
      await expect(summaryJump).toBeVisible();
      expect((await summaryJump.boundingBox())!.y).toBeGreaterThan(tabsBox!.y);
    } else {
      await expect(summaryJump).toBeHidden();
    }
    expect(optionsBox!.x).toBeGreaterThanOrEqual(tabsBox!.x + tabsBox!.width);
    expect(Math.abs(optionsBox!.y + optionsBox!.height / 2 - tabsBox!.y - tabsBox!.height / 2)).toBeLessThan(3);
    expect(optionsBox!.x + optionsBox!.width).toBeLessThanOrEqual(width);
    const standardAccommodation = await accommodation.innerText();

    await option("Standard").press("ArrowRight");
    await expect(option("Premium")).toBeChecked();
    await expect(option("Premium")).toBeFocused();
    await expect(accommodation).not.toHaveText(standardAccommodation);
    await category("Transportation").click();
    await expect(option("Premium")).toBeChecked();
    await expect(page.getByRole("tabpanel", { name: "Transportation", exact: true })).toBeVisible();
    for (const name of ["Activities", "Optional costs", "All services"]) {
      await category(name).click();
      await expect(optionGroup).toHaveCount(0);
    }
    await category("Accommodation").click();
    await expect(option("Premium")).toBeChecked();
  });
}

test("V5 L protects an unsaved package price when changing tier in Costing", async ({ page }) => {
  await page.goto("/proposal.html?version=al&proposal=v5g-across-rajasthan&section=Costing");
  const optionGroup = page.getByRole("radiogroup", { name: "Costing options", exact: true });
  const premium = optionGroup.getByRole("radio", { name: "Premium", exact: true });
  await page.getByRole("radio", { name: "Percent", exact: true }).click();
  const markup = page.getByRole("spinbutton", { name: "Markup", exact: true });
  await markup.fill("29");
  await expect(page.getByRole("button", { name: "Save price", exact: true })).toBeVisible();
  await premium.click();
  const discard = page.getByRole("alertdialog", { name: "Discard unsaved costing changes?" });
  await discard.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(markup).toHaveValue("29");
  await expect(optionGroup.getByRole("radio", { name: "Standard", exact: true })).toBeChecked();
  await premium.click();
  await discard.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(premium).toBeChecked();
});
