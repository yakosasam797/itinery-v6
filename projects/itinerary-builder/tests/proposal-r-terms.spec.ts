import { expect, test } from "@playwright/test";

const proposal = "/proposal.html?version=ac&proposal=v4r-rajasthan&section=Itinerary&tab=terms";

test("R opens the terms draft for writing and imports a file without replacing the draft", async ({ page }) => {
  await page.goto(proposal);
  const exclusions = page.getByRole("region", { name: "What's not included", exact: true });
  await exclusions.getByRole("button", { name: "Add exclusion", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add exclusion", exact: true });
  const draft = add.getByRole("textbox", { name: "Items to add" });
  await expect(draft).toBeFocused();
  await expect(add.getByRole("radiogroup", { name: "Add items using" })).toHaveCount(0);
  await draft.fill("Rail station luggage fees");

  const [wrongFile] = await Promise.all([
    page.waitForEvent("filechooser"), add.getByRole("button", { name: "Import", exact: true }).click(),
  ]);
  await wrongFile.setFiles({ name: "inclusions.md", mimeType: "text/markdown", buffer: Buffer.from("# Inclusions\n- Porter assistance") });
  await expect(add.getByText(/Import one section at a time/)).toBeVisible();
  await expect(draft).toHaveValue("Rail station luggage fees");

  const [correctFile] = await Promise.all([
    page.waitForEvent("filechooser"), add.getByRole("button", { name: "Import", exact: true }).click(),
  ]);
  await correctFile.setFiles({ name: "exclusions.md", mimeType: "text/markdown", buffer: Buffer.from("# Exclusions\n- Tickets for optional events") });
  await expect(draft).toHaveValue("Rail station luggage fees\nTickets for optional events");
  await expect(exclusions.getByText("Tickets for optional events", { exact: true })).toHaveCount(0);
  await add.getByRole("button", { name: "Add exclusion", exact: true }).click();
  await expect(exclusions.getByText("Rail station luggage fees", { exact: true })).toBeVisible();
  await expect(exclusions.getByText("Tickets for optional events", { exact: true })).toBeVisible();
});

test("R keeps reusable section templates available without another entry mode", async ({ page }) => {
  await page.goto(proposal);
  const payment = page.getByRole("region", { name: "Payment terms", exact: true });
  await payment.getByRole("button", { name: "Add payment term" }).click();
  const add = page.getByRole("dialog", { name: "Add payment term" });
  await add.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("menuitem", { name: "Payment reference", exact: true }).click();
  const draft = add.getByRole("textbox", { name: "Items to add" });
  await expect(draft).toHaveValue(/Please quote your booking reference/);
  await draft.fill("Include your itinerary reference with each payment.");
  await add.getByRole("checkbox", { name: "Save as a reusable template" }).check();
  await add.getByRole("textbox", { name: "Template name" }).fill("Itinerary payment reference");
  await add.getByRole("button", { name: "Add payment term", exact: true }).click();
  await payment.getByRole("button", { name: "Add payment term" }).click();
  await add.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("menuitem", { name: "Itinerary payment reference", exact: true }).click();
  await expect(draft).toHaveValue("Include your itinerary reference with each payment.");
});
