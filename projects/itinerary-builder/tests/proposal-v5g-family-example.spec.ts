import { expect, test } from "@playwright/test";

const example = "/proposal.html?version=ah&proposal=7551f2c2-fcb5-4225-9baf-3b6937f76eb9&section=Overview&journeyLayout=editable-worksheet";
const acrossRajasthan = "Across Rajasthan — Family trip";
const v5gProposals = "/proposal.html?version=ah&view=proposals&journeyLayout=editable-worksheet";

test("V5 G shows both families in the proposal and loads the complete trip in a fresh browser", async ({ page }) => {
  await page.goto(example);
  await expect(page.getByRole("heading", { name: "Rajasthan Family Trip", exact: true })).toBeVisible({ timeout: 25_000 });
  const families = page.getByRole("region", { name: "Families", exact: true });
  await expect(families.getByText("Agarwal family", { exact: true })).toBeVisible();
  await expect(families.getByText("Mehta family", { exact: true })).toBeVisible();
  await expect(families).toContainText("child age 8 with extra bed");
  await expect(families).toContainText("child age 5 without bed");

  await page.getByRole("tab", { name: "Proposal content", exact: true }).click();
  await expect(families).toHaveCount(0);
  const paymentTerms = page.getByRole("region", { name: "Payment terms", exact: true });
  await expect(paymentTerms).toBeVisible();
  const paymentTerm = "Use the proposal reference when making a payment.";
  await expect(paymentTerms).toContainText(paymentTerm);
  await expect(page.getByRole("heading", { name: "Bank details", exact: true })).toHaveCount(0);

  await page.getByRole("tab", { name: "Itinerary", exact: true }).click();
  const transport = page.getByRole("region", { name: "Transport", exact: true });
  const supplements = page.getByRole("region", { name: "Supplements", exact: true });
  await expect(transport.getByText("Jaipur Airport → Pink Courtyard Haveli", { exact: true })).toBeVisible();
  await expect(supplements.getByText("Optional Chokhi Dhani evening", { exact: true })).toBeVisible();
  const accommodation = page.getByRole("region", { name: "Accommodation", exact: true });
  await expect(accommodation.getByText("Deluxe Room", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Premium", exact: true }).click();
  await expect(accommodation.getByText("Premium Room", { exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = page.locator(".journey-preview-document");
  await expect(preview.locator(".cx-b-family-totals")).toContainText("Agarwal family");
  await expect(preview.locator(".cx-b-family-totals")).toContainText("Mehta family");
  await expect(preview).toContainText("Premium Room");
  await expect(preview).toContainText("Amber Fort");
  const bookingTerms = preview.locator("details").filter({ has: page.getByText("Cancellation and terms", { exact: true }) });
  await bookingTerms.locator("summary").click();
  await expect(bookingTerms.getByText(paymentTerm)).toBeVisible();
  await expect(bookingTerms.getByRole("link", { name: "How you'll pay" })).toHaveAttribute("href", "#payments");
  await expect(preview.getByText("Bank details", { exact: true })).toHaveCount(0);
});

test("the Maya Mehta copy opens from Proposals with two families and a priced multi-city itinerary", async ({ page }) => {
  await page.goto(v5gProposals);
  await page.getByPlaceholder("Search proposals").fill("Across Rajasthan");
  const proposals = page.getByRole("grid", { name: "Saved proposals" });
  await expect(proposals.getByText("Across Rajasthan, from forts to lakes", { exact: true })).toBeVisible();
  await proposals.getByText(acrossRajasthan, { exact: true }).click();
  await expect(page.getByRole("heading", { name: acrossRajasthan, level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/proposal=v5g-across-rajasthan/);

  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await tab("Overview").click();
  const families = page.getByRole("region", { name: "Families", exact: true });
  await expect(families.getByRole("listitem")).toHaveCount(2);
  await expect(families).toContainText("Maya's family");
  await expect(families).toContainText("Arjun's family");

  await tab("Itinerary").click();
  const accommodation = page.getByRole("region", { name: "Accommodation", exact: true });
  for (const city of ["Jaipur", "Pushkar", "Jodhpur", "Udaipur"]) {
    await expect(accommodation.getByText(city, { exact: true }).first()).toBeVisible();
  }
  const transport = page.getByRole("region", { name: "Transport", exact: true });
  expect(await transport.getByRole("row").count()).toBeGreaterThanOrEqual(6);
  await expect(transport).toContainText("Jaipur");
  await expect(transport).toContainText("Ranakpur");
  await expect(transport).toContainText("Udaipur");

  await tab("Proposal content").click();
  const content = page.getByRole("tabpanel", { name: "Proposal content", exact: true });
  await expect(content.getByRole("heading", { name: "Families", exact: true })).toHaveCount(0);
  const exclusions = content.getByRole("region", { name: "Exclusions", exact: true });
  const excluded = await exclusions.getByRole("listitem").allTextContents();
  expect(excluded.length).toBeGreaterThan(0);
  expect(excluded.length).toBeLessThanOrEqual(3);
  await expect(content.getByRole("region", { name: "Terms and conditions", exact: true }).getByRole("listitem")).toHaveCount(0);
  await expect(content.getByRole("heading", { name: "Bank details", exact: true })).toHaveCount(0);

  await tab("Costing").click();
  const costing = page.getByRole("region", { name: "Proposal costing" });
  await expect(costing.getByText("₹5,46,317", { exact: true }).first()).toBeVisible();
  await page.getByRole("radio", { name: "Premium", exact: true }).click();
  await expect(costing.getByText("₹16,81,307", { exact: true }).first()).toBeVisible();

  await tab("Preview").click();
  const preview = page.locator(".journey-preview-document");
  await expect(preview.locator(".cx-b-family-totals")).toContainText("Maya's family");
  await expect(preview.locator(".cx-b-family-totals")).toContainText("Arjun's family");
  await expect(preview).toContainText("Amber Fort");
  await expect(preview).toContainText("Udaipur");
  await expect(preview.getByRole("radio", { name: /Premium.*16,81,307/ }).first()).toBeChecked();
  const customerExclusions = preview.locator("details").filter({ has: page.getByText("What's not included", { exact: true }) });
  await customerExclusions.locator("summary").click();
  await expect(customerExclusions.getByText("The sunset boat ride on Lake Pichola is optional and priced separately.")).toBeVisible();
  const cancellation = preview.locator("details").filter({ has: page.getByText("Cancellation policy", { exact: true }) });
  await cancellation.locator("summary").click();
  await expect(cancellation.getByText("The deposit is refundable", { exact: false })).toBeVisible();
});
