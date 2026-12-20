import { expect, test } from "@playwright/test";

const proposal = "/proposal.html?version=ah&proposal=v5g-across-rajasthan&section=Itinerary&tab=terms&journeyLayout=editable-worksheet";
const lastPolicyLine = "Final condition: contact your trip planner to confirm late arrival arrangements.";
const longExclusion = `Independent booking details. ${"The quote excludes services booked directly outside this itinerary. ".repeat(38)}End of exclusion.`;
const longPolicy = [
  "Changes to the trip",
  ...Array.from({ length: 24 }, (_, index) =>
    `Policy note ${index + 1}. Please confirm any changes with the trip planner before making your own arrangements. The planner will explain which parts of the proposed itinerary are affected and confirm the new dates in writing.`),
  lastPolicyLine,
].join("\n\n");

test("V5 G keeps long proposal text readable for staff, customers and the PDF renderer", async ({ page }) => {
  await page.goto(proposal);
  const content = page.getByRole("tabpanel", { name: "Proposal content", exact: true });
  await content.getByRole("button", { name: "Add exclusion", exact: true }).click();
  const exclusionEditor = page.getByRole("dialog", { name: "Add exclusion", exact: true });
  await exclusionEditor.getByRole("textbox", { name: "Items to add" }).fill(longExclusion);
  await exclusionEditor.getByRole("button", { name: "Add exclusion", exact: true }).click();
  const exclusions = content.getByRole("region", { name: "Exclusions", exact: true });
  await exclusions.getByRole("button", { name: "Show full text" }).click();
  await expect(exclusions.getByText(longExclusion, { exact: true })).toBeVisible();

  await content.getByRole("button", { name: "Add important notes" }).click();
  const editor = page.getByRole("dialog", { name: "Add important notes" });
  const field = editor.getByRole("textbox", { name: "Important notes" });

  const oversized = "Long text ".repeat(2_001);
  await field.fill(oversized);
  await expect(field).toHaveValue(oversized);
  await expect(editor.getByText("This section can hold up to 20,000 characters.")).toBeVisible();
  await expect(editor.getByRole("button", { name: "Add to proposal" })).toBeDisabled();

  await field.fill(longPolicy);
  await editor.getByRole("button", { name: "Add to proposal" }).click();
  const staffNotes = content.getByRole("region", { name: "Important notes", exact: true });
  await expect(staffNotes.getByText(lastPolicyLine)).toHaveCount(0);
  await staffNotes.getByRole("button", { name: "Show full text" }).click();
  await expect(staffNotes.getByText(lastPolicyLine)).toBeVisible();
  await page.getByRole("button", { name: "Save proposal", exact: true }).click();
  await expect(page.getByText("Proposal saved", { exact: true })).toBeVisible();

  await page.reload();
  await expect(staffNotes.getByRole("button", { name: "Show full text" })).toBeVisible();
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("tabpanel", { name: "Preview", exact: true });
  const staffPreview = preview.locator(".journey-preview-document");
  const previewNotes = staffPreview.locator("details").filter({ has: page.getByText("Important notes", { exact: true }) });
  await previewNotes.locator("summary").click();
  await expect(previewNotes.getByText(lastPolicyLine, { exact: true })).toBeVisible();

  const [customer] = await Promise.all([
    page.waitForEvent("popup"), preview.getByRole("button", { name: "Customer view", exact: true }).click(),
  ]);
  await customer.setViewportSize({ width: 390, height: 844 });
  const customerNotes = customer.locator("article.cx-itinerary details")
    .filter({ has: customer.getByText("Important notes", { exact: true }) });
  const customerExclusions = customer.locator("article.cx-itinerary details")
    .filter({ has: customer.getByText("What's not included", { exact: true }) });
  await customerExclusions.locator("summary").click();
  await expect(customerExclusions.getByRole("listitem").last()).toHaveText(longExclusion);
  await customerNotes.locator("summary").click();
  expect(await customerNotes.locator("p").allTextContents()).toEqual(longPolicy.split("\n\n"));
  await expect(customerNotes.getByText(lastPolicyLine, { exact: true })).toBeVisible();
  expect(await customer.locator("html").evaluate((html) => html.scrollWidth)).toBe(390);
  await customer.close();

  await page.route("**/api/pdf", (route) => route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4" }));
  await preview.getByRole("button", { name: "More preview actions" }).click();
  const [request] = await Promise.all([
    page.waitForRequest("**/api/pdf"),
    page.getByRole("menuitem", { name: /Download (?:draft )?PDF/ }).click(),
  ]);
  const { document } = request.postDataJSON();
  expect(document.exclusions).toContain(longExclusion);
  expect(document.customTerms).toContainEqual(expect.objectContaining({
    title: "Important notes", content: longPolicy,
  }));
});
