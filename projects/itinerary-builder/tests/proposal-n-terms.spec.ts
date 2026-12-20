import { expect, test } from "@playwright/test";

const proposal = "/proposal.html?version=y&proposal=v4n-rajasthan&section=Itinerary";

test("staff add, edit, and remove proposal clauses", async ({ page }) => {
  await page.goto(proposal);
  await page.getByRole("tab", { name: "Inclusions & terms" }).click();
  const inclusions = page.getByRole("region", { name: "What's included", exact: true });
  const add = inclusions.getByRole("button", { name: "Add inclusion" });
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add inclusion" });
  await dialog.getByRole("button", { name: "Add inclusion" }).click();
  await expect(dialog.getByText("Enter text for this item.")).toBeVisible();
  await dialog.getByRole("textbox").fill("Reserved train seats\nAirport meet and greet");
  await dialog.getByRole("button", { name: "Add inclusion" }).click();
  await expect(inclusions.getByText("Reserved train seats", { exact: true })).toBeVisible();
  await expect(inclusions.getByText("Airport meet and greet", { exact: true })).toBeVisible();
  await expect(add).toBeFocused();

  const firstAdded = inclusions.getByRole("listitem").filter({ hasText: "Reserved train seats" });
  await firstAdded.getByRole("button", { name: /Actions for inclusion/ }).click();
  await page.getByRole("menuitem", { name: "Edit inclusion" }).click();
  const edit = page.getByRole("dialog", { name: "Edit inclusion" });
  await edit.getByRole("textbox").fill("Reserved train and ferry seats");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(inclusions.getByText("Reserved train and ferry seats", { exact: true })).toBeVisible();

  const updated = inclusions.getByRole("listitem").filter({ hasText: "Reserved train and ferry seats" });
  await updated.getByRole("button", { name: /Actions for inclusion/ }).click();
  await page.getByRole("menuitem", { name: "Remove inclusion" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove item" }).click();
  await expect(updated).toHaveCount(0);
  await page.reload();
  if (await page.getByRole("tab", { name: "Inclusions & terms" }).getAttribute("aria-selected") !== "true") {
    await page.getByRole("tab", { name: "Inclusions & terms" }).click();
  }
  await expect(inclusions.getByText("Airport meet and greet", { exact: true })).toBeVisible();
  await expect(inclusions.getByText("Reserved train and ferry seats", { exact: true })).toHaveCount(0);
});

test("a Markdown import can populate all sections and leaves existing clauses in place", async ({ page }) => {
  await page.goto(proposal);
  await page.getByRole("tab", { name: "Inclusions & terms" }).click();
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("combobox", { name: "Add to" }).click();
  await page.getByRole("option", { name: "Use section headings" }).click();
  await page.getByRole("textbox", { name: "Text to import" }).fill("A sentence without a heading");
  await page.getByRole("button", { name: "Review import" }).click();
  await expect(page.getByText(/Put an Inclusions, Exclusions or Booking terms heading/)).toBeVisible();

  await page.getByText("Text file", { exact: true }).click();
  await page.getByLabel("Choose a terms file").setInputFiles({
    name: "trip-conditions.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Inclusions\n- Luggage handling\n- Luggage handling\n# Exclusions\n- Porter gratuities\n# Booking terms\n- Final names due 7 days before departure"),
  });
  await expect(page.getByText("trip-conditions.md", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review import" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Luggage handling" })).toHaveCount(1);
  await page.getByRole("button", { name: "Import 3 items" }).click();

  await expect(page.getByRole("region", { name: "What's included", exact: true }).getByText("Luggage handling")).toBeVisible();
  await expect(page.getByText(/Four nights with breakfast/)).toBeVisible();
  await expect(page.getByRole("region", { name: "What's not included", exact: true }).getByText("Porter gratuities")).toBeVisible();
  await expect(page.getByRole("region", { name: "Booking terms", exact: true }).getByText("Final names due 7 days before departure")).toBeVisible();

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("textbox", { name: "Text to import" }).fill("Luggage handling\nPeak-season permits");
  await page.getByRole("button", { name: "Review import" }).click();
  await page.getByRole("button", { name: "Import 1 item" }).click();
  await expect(page.getByText("Luggage handling", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Peak-season permits", { exact: true })).toBeVisible();
});
