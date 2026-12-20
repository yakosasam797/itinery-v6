import { expect, test } from "@playwright/test";

const proposal = "/proposal.html?version=ab&proposal=v4q-rajasthan";
const customer = `${proposal}&customerPreview=1&previewLayout=journey-rajasthan&brand=travel-munk`;

test("a named custom term can be saved, edited, shared and removed", async ({ page, context }) => {
  await page.goto(`${proposal}&section=Itinerary&tab=terms`);
  await expect(page.getByRole("heading", { name: "Inclusions & terms", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Add custom term" }).click();
  const dialog = page.getByRole("dialog", { name: "Add custom term" });
  await dialog.getByRole("textbox", { name: "Title" }).fill("Travel documents");
  await dialog.getByRole("textbox", { name: "Term text" }).fill("Carry an original photo ID.");
  await dialog.getByRole("button", { name: "Add term", exact: true }).click();
  await page.reload();
  const custom = page.getByRole("region", { name: "Travel documents" });
  await expect(custom.getByText("Carry an original photo ID.")).toBeVisible();
  await custom.getByRole("button", { name: "Actions for Travel documents" }).click();
  await page.getByRole("menuitem", { name: "Edit custom term" }).click();
  const editor = page.getByRole("dialog", { name: "Edit custom term" });
  await editor.getByRole("textbox", { name: "Term text" }).fill("Keep your photo ID available at hotel check-in.");
  await editor.getByRole("button", { name: "Save changes" }).click();
  const preview = await context.newPage();
  await preview.goto(customer);
  const term = preview.locator(".cx-terms details").filter({ hasText: "Travel documents" });
  await expect(term).toBeVisible();
  if (await term.getAttribute("open") === null) await term.locator("summary").click();
  await expect(term).toContainText("Keep your photo ID available at hotel check-in.");
  await custom.getByRole("button", { name: "Actions for Travel documents" }).click();
  await page.getByRole("menuitem", { name: "Remove custom term" }).click();
  await page.getByRole("button", { name: "Remove item" }).click();
  await expect(custom).toHaveCount(0);
});

test("Q offers section templates inside Add, and named templates survive a reload", async ({ page }) => {
  await page.goto(proposal);
  const termsTab = page.getByRole("tab", { name: "Inclusions & terms" });
  await termsTab.click();
  await expect(page.getByRole("button", { name: "Import", exact: true })).toHaveCount(0);
  const bookingTerms = page.getByRole("region", { name: "Booking terms", exact: true });
  await expect(bookingTerms.getByText(/cancellations made at least 30 days/)).toBeVisible();
  await expect(bookingTerms.getByText(/A 25% deposit is due/)).toHaveCount(0);

  for (const [section, action, template] of [
    ["What's included", "Add inclusion", "Trip services"],
    ["What's not included", "Add exclusion", "Personal and optional expenses"],
    ["Booking terms", "Add condition", "Traveller detail changes"],
    ["Payment terms", "Add payment term", "Payment reference"],
  ]) {
    const add = page.getByRole("region", { name: section, exact: true }).getByRole("button", { name: action, exact: true });
    await add.click();
    const dialog = page.getByRole("dialog", { name: action, exact: true });
    await dialog.getByRole("radio", { name: "Use template" }).click();
    await dialog.getByRole("combobox", { name: "Template" }).click();
    await page.getByRole("option", { name: new RegExp(template) }).click();
    await dialog.getByRole("button", { name: "Insert template" }).click();
    await expect(dialog.getByRole("textbox", { name: "Items to add" })).not.toBeEmpty();
    if (section === "Payment terms") {
      await dialog.getByRole("textbox", { name: "Items to add" }).fill("Please include the trip reference on each bank transfer.");
      await dialog.getByRole("checkbox", { name: "Save as a reusable template" }).check();
      await dialog.getByRole("textbox", { name: "Template name" }).fill("Bank transfer instructions");
      await dialog.getByRole("button", { name: action, exact: true }).click();
    } else {
      await dialog.getByRole("button", { name: "Cancel" }).click();
    }
    await expect(add).toBeFocused();
  }

  await page.reload();
  await termsTab.click();
  const payment = page.getByRole("region", { name: "Payment terms", exact: true });
  await expect(payment.getByText("Please include the trip reference on each bank transfer.")).toBeVisible();
  await payment.getByRole("button", { name: "Add payment term" }).click();
  const dialog = page.getByRole("dialog", { name: "Add payment term" });
  await dialog.getByRole("radio", { name: "Use template" }).click();
  await dialog.getByRole("combobox", { name: "Template" }).click();
  await page.getByRole("option", { name: /Bank transfer instructions/ }).click();
  await dialog.getByRole("button", { name: "Insert template" }).click();
  await expect(dialog.getByRole("textbox", { name: "Items to add" })).toHaveValue("Please include the trip reference on each bank transfer.");
  await dialog.getByRole("button", { name: "Add payment term", exact: true }).click();
  await expect(dialog.getByText("The proposal already contains these items.")).toBeVisible();

  await page.goto(customer);
  const customerTerms = page.locator(".cx-terms");
  const clause = customerTerms.getByText(/Please include the trip reference on each bank transfer/);
  const termsSection = customerTerms.locator("details").filter({ hasText: /Please include the trip reference on each bank transfer/ });
  await expect(termsSection).toHaveCount(1);
  if (await termsSection.getAttribute("open") === null) await termsSection.locator("summary").click();
  await expect(clause).toBeVisible();
  await expect(customerTerms.getByText(/A 25% deposit is due/)).toHaveCount(0);
});

test("Q imports paste and text files in the selected section before publishing the draft", async ({ page }) => {
  await page.goto(proposal);
  await page.getByRole("tab", { name: "Inclusions & terms" }).click();
  const exclusions = page.getByRole("region", { name: "What's not included", exact: true });
  const inclusion = page.getByRole("region", { name: "What's included", exact: true });
  await exclusions.getByRole("button", { name: "Add exclusion" }).click();
  const dialog = page.getByRole("dialog", { name: "Add exclusion" });
  await dialog.getByRole("radio", { name: "Import" }).click();
  await dialog.getByRole("textbox", { name: "Text to import" }).fill("# Inclusions\n- The wrong section");
  await dialog.getByRole("button", { name: "Add exclusion" }).click();
  await expect(dialog.getByText(/Import one section at a time/)).toBeVisible();
  await dialog.getByRole("textbox", { name: "Text to import" }).fill("# Exclusions\n- Train porters\n1. Rail station locker fees");
  await dialog.getByRole("button", { name: "Add exclusion" }).click();
  await expect(exclusions.getByText("Train porters", { exact: true })).toBeVisible();
  await expect(exclusions.getByText("Rail station locker fees", { exact: true })).toBeVisible();
  await expect(inclusion.getByText("Train porters", { exact: true })).toHaveCount(0);

  await inclusion.getByRole("button", { name: "Add inclusion" }).click();
  const add = page.getByRole("dialog", { name: "Add inclusion" });
  await add.getByRole("radio", { name: "Import" }).click();
  await add.getByLabel("Terms file").setInputFiles({
    name: "coverage.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Inclusions\n- Railway assistance\n- Railway assistance"),
  });
  await expect(add.getByText("coverage.md added to the draft.")).toBeVisible();
  await expect(add.getByRole("textbox", { name: "Text to import" })).toHaveValue("Railway assistance\nRailway assistance");
  await expect(inclusion.getByText("Railway assistance", { exact: true })).toHaveCount(0);
  await add.getByRole("button", { name: "Add inclusion" }).click();
  await expect(inclusion.getByText("Railway assistance", { exact: true })).toHaveCount(1);
});
