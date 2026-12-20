import { expect, test, type Page } from "@playwright/test";

const rajasthan = "/proposal.html?version=z&proposal=v4o-rajasthan";
const jaipurStay = "Pink Courtyard Haveli";
const jaipurTransfer = "Jaipur airport pickup";
const premiumStay = "Amber View Palace";
const costEditor = (page: Page, name: string) => page.getByRole("button", { name: `Edit costing for ${name}`, exact: true });

test.use({ actionTimeout: 10_000 });

async function quote(page: Page, name: string, amount: number, supplier = "Rajasthan Travel Desk", reference?: string) {
  await costEditor(page, name).click();
  await page.getByLabel("Supplier or vendor").fill(supplier);
  await page.getByLabel("Supplier amount").fill(String(amount));
  if (reference) await page.getByLabel("Quote note or reference").fill(reference);
  await page.getByRole("button", { name: "Save and use manual quote" }).click();
  await expect(page.getByText("Saved supplier quote", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close editor" }).click();
}

async function packagePrice(page: Page, amount: number) {
  await page.getByRole("button", { name: "Set selling price", exact: true }).click();
  await page.getByLabel("Final customer price").fill(String(amount));
  await page.getByRole("button", { name: "Save selling price" }).click();
  await expect(page.getByText("Priced", { exact: true })).toBeVisible();
}

test("Rajasthan uses the same services through option costing and customer preview", async ({ page, context }) => {
  test.setTimeout(90_000);
  await page.goto(`${rajasthan}&section=Itinerary`);
  await expect(page.getByRole("tab", { name: "Itinerary", exact: true })).toBeVisible({ timeout: 15_000 });
  const stayRow = page.getByRole("listitem", { name: new RegExp(jaipurStay) }).first();
  await expect(stayRow.getByText(/Booked/)).toBeVisible();
  await expect(stayRow.getByText("Needs pricing", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^More actions for Rajasthan heritage/ }).click();
  await expect(page.getByRole("menuitem", { name: /^Create customer version/ })).toBeDisabled();
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Costing" }).click();
  await costEditor(page, jaipurStay).click();
  await page.getByRole("button", { name: "Bring price from rate card" }).click();
  await expect(page.getByText("Saved rate-card result")).toBeVisible();
  await page.getByLabel("Supplier or vendor").fill("Private hotel contact");
  await page.getByLabel("Supplier amount").fill("18300");
  await page.getByLabel("Quote note or reference").fill("Negotiated over WhatsApp");
  await page.getByRole("button", { name: "Save and use manual quote" }).click();
  await expect(page.getByText("Saved rate-card result")).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: "Negotiated over WhatsApp" })).toBeVisible();
  await page.getByRole("button", { name: "Close editor" }).click();

  await costEditor(page, jaipurTransfer).click();
  await expect(page.getByRole("button", { name: "Bring price from rate card" })).toBeDisabled();
  await page.getByRole("button", { name: "Close editor" }).click();
  await quote(page, jaipurTransfer, 8500, "Rajputana Cabs");
  const names = await page.getByRole("button", { name: /^Edit costing for / }).evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute("aria-label")?.replace(/^Edit costing for /, "") ?? ""));
  for (const name of names.filter((name) => name !== jaipurStay && name !== jaipurTransfer)) await quote(page, name, 2500);
  await packagePrice(page, 85000);

  await page.getByRole("tab", { name: "Itinerary", exact: true }).click();
  await page.getByRole("button", { name: "Add option", exact: true }).click();
  await page.getByRole("dialog", { name: "Add option" }).getByRole("button", { name: "Add option" }).click();
  await expect(page.getByRole("button", { name: /^Premium/ }).first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: `More for ${jaipurStay}`, exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Edit stay", exact: true }).click();
  await page.getByRole("button", { name: "Choose another hotel" }).click();
  await page.getByPlaceholder("Search hotels by name or area").fill(premiumStay);
  await page.getByRole("button", { name: new RegExp(premiumStay) }).first().click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("listitem", { name: new RegExp(premiumStay) }).first().getByText("Needs pricing", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: `More for ${jaipurTransfer}`, exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit transfer", exact: true }).click();
  await page.getByLabel("Vehicle type").fill("Innova Crysta");
  await page.getByRole("button", { name: "Save changes" }).click();

  await page.getByRole("tab", { name: "Costing" }).click();
  await expect(page.getByText("2 services need pricing", { exact: true })).toBeVisible();
  await quote(page, premiumStay, 28000);
  await quote(page, jaipurTransfer, 14000);
  await packagePrice(page, 102000);

  const preview = context.waitForEvent("page");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const customer = await preview;
  await expect(customer.getByText(/₹\s*1,02,000/).first()).toBeVisible();
  await expect(customer.getByText(premiumStay, { exact: true }).first()).toBeVisible();
  await expect(customer.getByText("Innova Crysta", { exact: true }).first()).toBeVisible();
  await customer.getByRole("radio", { name: /^Standard/ }).first().press("Space");
  await expect(customer.getByText(/₹\s*85,000/).first()).toBeVisible();
  await expect(customer.getByText(jaipurStay, { exact: true }).first()).toBeVisible();
  await expect(customer.getByText("Negotiated over WhatsApp")).toHaveCount(0);
  await expect(customer.getByText("Private hotel contact")).toHaveCount(0);
  await expect(customer.getByText("Agency margin")).toHaveCount(0);
  await customer.close();

  await page.getByRole("button", { name: /^More actions for Rajasthan heritage/ }).click();
  await page.getByRole("menuitem", { name: /^Create customer version/ }).click();
  await page.getByRole("button", { name: "Review version 1" }).click();
  await expect(page.getByText(/Version 1.*Awaiting local response/)).toBeVisible();
  const premiumOption = page.getByRole("radio", { name: /^Premium/ }).first();
  await premiumOption.press("Space");
  await page.getByRole("button", { name: /^Accept Premium/ }).first().click();
  const acceptance = page.getByRole("dialog", { name: "Accept Premium?" });
  await acceptance.getByLabel("Your full name").fill("Nikhil Mehta");
  await acceptance.getByRole("checkbox").check();
  await acceptance.getByRole("button", { name: "Confirm acceptance" }).click();
  await expect(page.getByText(/Version 1.*Accepted.*expires/)).toBeVisible();
  await page.getByRole("button", { name: "Close Customer version 1" }).click();
  await page.getByRole("button", { name: "Create draft booking" }).click();
  await expect(page.getByRole("heading", { name: "Draft bookings" })).toBeVisible();
  await page.getByRole("button", { name: "Compare with accepted version" }).click();
  await expect(page.getByText(/Accepted selling total: ₹\s*1,02,000/)).toBeVisible();
  await expect(page.getByText(premiumStay, { exact: true })).toBeVisible();
  await expect(page.getByText(jaipurStay, { exact: true })).toHaveCount(0);
});

test("adding a booked hotel without an applicable rate still creates a costing row", async ({ page }) => {
  await page.goto(`${rajasthan}&section=Itinerary`);
  const firstDay = page.getByRole("article", { name: /^Day 1,/ });
  await firstDay.getByRole("button", { name: "Add", exact: true }).click();
  await firstDay.getByRole("button", { name: "Add stay", exact: true }).click();
  await page.getByPlaceholder("Search hotels by name or area").fill(premiumStay);
  await page.getByRole("button", { name: new RegExp(premiumStay) }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("radio", { name: "Yes", exact: true }).click();
  await page.getByRole("button", { name: /^Supplier pricing/ }).click();
  await expect(page.getByRole("button", { name: "Bring price from rate card" })).toBeDisabled();
  await page.getByRole("button", { name: "Add to itinerary" }).click();
  const stay = firstDay.getByRole("listitem", { name: new RegExp(premiumStay) });
  await expect(stay.getByText("Booked", { exact: true })).toBeVisible();
  await expect(stay.getByText("Needs pricing", { exact: true })).toBeVisible();
  await firstDay.getByRole("button", { name: `More for ${premiumStay}` }).click();
  await page.getByRole("menuitem", { name: "Open in Costing" }).click();
  await expect(page.getByRole("heading", { name: premiumStay, exact: true })).toBeVisible();
  await expect(page.getByText("11 services need pricing", { exact: true })).toBeVisible();
});
