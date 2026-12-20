import { expect, test, type Page } from "@playwright/test";

const staff = "/proposal.html?version=n";
test.setTimeout(75_000);

async function openBali(page: Page, section: string, sharedUbud = false) {
  await page.goto(staff);
  await page.getByRole("heading", { name: "Queries", exact: true }).waitFor({ timeout: 20_000 });
  const id = await page.evaluate(async (sharedUbud) => {
    const modelPath = "/src/proposal/l-model.ts";
    const supplyPath = "/src/supply/index.ts";
    const tiersPath = "/src/proposal/v4b/tiers-model.ts";
    const { applyV4BaliPlan, initialOperationalProposal, operationsStorageKey } = await import(modelPath) as typeof import("../site/src/proposal/l-model");
    const { seedSupply } = await import(supplyPath) as typeof import("../site/src/supply");
    const { mergeTierGroup } = await import(tiersPath) as typeof import("../site/src/proposal/v4b/tiers-model");
    const sample = applyV4BaliPlan(initialOperationalProposal(), seedSupply(), true);
    const ubud = sample.days.flatMap(({ services }) => services).find(({ inventoryItemId }) => inventoryItemId === "ubud-nature");
    if (!ubud) throw new Error("The sample is missing the Ubud stay.");
    const proposal = sharedUbud ? mergeTierGroup(sample, ubud.id) : sample;
    localStorage.setItem(operationsStorageKey, JSON.stringify([proposal]));
    return proposal.id;
  }, sharedUbud);
  await page.goto(`${staff}&proposal=${id}&section=${section}`);
  await expect(page.getByRole("tab", { name: new RegExp(`^${section}\\b`) })).toHaveAttribute("aria-selected", "true");
  return id;
}

async function choosePremium(page: Page) {
  await page.getByRole("radiogroup", { name: "Option", exact: true })
    .getByRole("radio", { name: /^Premium/ }).click();
  await expect(page).toHaveURL(/[?&]tier=premium(?:&|$)/);
}

async function stayActions(page: Page, action: string) {
  await page.getByRole("button", { name: "Actions for Ubud Nature Retreat", exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

test("T13 requires all travellers to be placed and children to have ages", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openBali(page, "Overview");
  await expect(page.locator(".v4-record-heading")).toContainText("4 travellers · 2 families · 2 rooms");
  await page.getByRole("button", { name: "Edit trip requirements" }).click();
  const form = page.getByRole("form", { name: "Trip requirements" });
  const family = form.getByRole("region", { name: "Sharma family", exact: true });
  const save = form.getByRole("button", { name: "Save trip details", exact: true });
  const sunita = form.getByRole("region", { name: "Sunita Sharma", exact: true });
  await expect(sunita.getByText("Rahul's mother", { exact: true })).toBeVisible();
  await sunita.getByRole("spinbutton", { name: "Sunita Sharma age" }).fill("110");
  const needs = sunita.getByRole("textbox", { name: "Sunita Sharma dietary or mobility needs" });
  await expect(needs).toHaveValue(/Easy access.*Vegetarian/);
  await needs.fill("Requires step-free access to rooms, transfers and activities. Vegetarian, with meals planned in advance.");
  expect(await needs.evaluate((input: HTMLTextAreaElement) => {
    const table = input.closest(".v4b-family-table");
    const scroller = table?.firstElementChild;
    return {
      tableOverflow: scroller ? scroller.scrollWidth - scroller.clientWidth : null,
      needsOverflow: input.scrollHeight - input.clientHeight,
    };
  })).toEqual({ tableOverflow: 0, needsOverflow: 0 });
  await form.getByRole("button", { name: "More children", exact: true }).first().click();
  await expect(form.getByRole("status").filter({ hasText: "Still to place: 1 child" })).toBeVisible();
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "Place everyone in a family before saving" })).toBeVisible();
  await family.getByRole("button", { name: "More children", exact: true }).click();
  await expect(form.getByText("Everyone has a family", { exact: true })).toBeVisible();
  await expect(family.getByRole("spinbutton", { name: "Child 2 age", exact: true })).toHaveValue("");
  await save.click();
  await expect(family.getByText("Enter the child's age.", { exact: true }).first()).toBeVisible();
  await family.getByRole("spinbutton", { name: "Child 2 age", exact: true }).fill("6");
  await save.click();
  await expect(family.getByText("Enter the traveller’s name.", { exact: true })).toBeVisible();
  await family.getByRole("textbox", { name: "Child 2 name", exact: true }).fill("Mira Sharma");
  await family.getByRole("combobox", { name: "Aarav Sharma room", exact: true }).click();
  await expect(page.getByRole("option", { name: "Room 1", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "Room 2", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await save.click();
  await expect(page.locator(".v4-record-heading")).toContainText("5 travellers · 2 families · 2 rooms");
});

test("T11 and T12 fork a stay, merge it, then remove a Premium-only copy", async ({ page }) => {
  const id = await openBali(page, "Itinerary", true);
  await page.getByRole("radio", { name: /^Stays/ }).click();
  const comfort = page.getByRole("radiogroup", { name: "Option", exact: true }).getByRole("radio", { name: /^Comfort/ });
  const comfortQuote = await comfort.innerText();
  await choosePremium(page);
  await stayActions(page, "Make different for Premium");
  const edit = page.getByRole("dialog", { name: "Edit service" });
  await expect(edit).toBeVisible();
  await edit.getByRole("textbox", { name: "Service title" }).fill("Premium Ubud stay");
  await edit.getByRole("button", { name: "Save service", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit Premium Ubud stay" })).toContainText("Premium only");
  await expect(comfort).toHaveText(comfortQuote);
  await expect(page.locator(".v4b-rail-difference").first()).toBeVisible();
  await comfort.click();
  await expect(page.getByRole("button", { name: "Edit Ubud Nature Retreat" })).toContainText("Comfort only");
  await expect(page.getByRole("button", { name: "Edit Premium Ubud stay" })).toHaveCount(0);
  await stayActions(page, "Use this in every option");
  await page.getByRole("alertdialog").getByRole("button", { name: "Use in every option" }).click();
  await choosePremium(page);
  await expect(page.getByRole("button", { name: "Edit Ubud Nature Retreat" })).not.toContainText("Premium only");
  await stayActions(page, "Make different for Premium");
  await edit.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Option actions" }).click();
  await page.getByRole("menuitem", { name: "Manage options" }).click();
  const form = page.getByRole("form", { name: "Trip requirements" });
  await form.getByRole("button", { name: "Premium actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete option" }).click();
  await form.getByRole("button", { name: "Save trip details", exact: true }).click();
  await page.goto(`${staff}&proposal=${id}&section=Itinerary&tier=premium`);
  await expect(page.getByRole("button", { name: "Edit Ubud Nature Retreat" })).toHaveCount(1);
  await expect(page.getByRole("radiogroup", { name: "Option", exact: true })).toHaveCount(0);
  await expect(page.getByText(/Comfort only|Premium only/)).toHaveCount(0);
});

test("T16 keeps Premium selected after reload and across staff tabs", async ({ page }) => {
  const id = await openBali(page, "Itinerary");
  await page.getByRole("radio", { name: /^Stays/ }).click();
  await expect(page.getByRole("button", { name: "Edit Ubud Nature Retreat" })).toBeVisible();
  await choosePremium(page);
  await expect(page.getByRole("button", { name: "Edit Ubud Valley View Retreat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Ubud Nature Retreat" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("radiogroup", { name: "Option", exact: true }).getByRole("radio", { name: /^Premium/ })).toBeChecked();
  await page.getByRole("tab", { name: "Costing" }).click();
  await expect(page.getByRole("region", { name: "Payment schedule · Premium" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Option totals" })).toContainText("Comfort");
  await expect(page.getByRole("table", { name: "What each family pays" })).toContainText("Sharma family");
  await page.getByRole("tab", { name: "Preview" }).click();
  await page.getByRole("combobox", { name: "Viewing as" }).click();
  await page.getByRole("option", { name: "Sunita Sharma" }).click();
  await expect(page).toHaveURL(/[?&]family=sunita(?:&|$)/);
  await expect(page.getByRole("button", { name: "Copy link for Sunita Sharma" })).toBeVisible();
  await page.goto(`/proposal.html?version=m&proposal=${id}&section=Itinerary&tier=premium`);
  await expect(page.getByRole("button", { name: "Edit Ubud Nature Retreat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Ubud Valley View Retreat" })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "Option", exact: true })).toHaveCount(0);
});

test("options reorder by keyboard and invalid instalments block only the affected option", async ({ page }) => {
  await openBali(page, "Itinerary");
  await page.getByRole("button", { name: "Option actions" }).click();
  await page.getByRole("menuitem", { name: "Manage options" }).click();
  const form = page.getByRole("form", { name: "Trip requirements" });
  const handle = form.getByRole("button", { name: "Reorder Premium" });
  await expect(handle).toHaveAccessibleDescription("Use the up and down arrow keys to reorder.");
  await handle.focus();
  await page.keyboard.press("ArrowUp");
  await expect(handle).toBeFocused();
  await expect(form.locator('[aria-live="polite"]').filter({ hasText: "Premium moved to position 1 of 2." })).toHaveCount(1);
  await expect(form.getByRole("heading", { name: "1 · Premium" })).toBeVisible();
  await form.getByRole("button", { name: "Save trip details" }).click();

  await page.getByRole("tab", { name: "Costing" }).click();
  const options = page.getByRole("radiogroup", { name: "Option", exact: true }).getByRole("radio");
  await expect(options.first()).toHaveAccessibleName(/^Premium/);
  await choosePremium(page);
  const schedule = page.getByRole("region", { name: "Payment schedule · Premium" });
  await schedule.getByRole("spinbutton", { name: "Amount · Step 1" }).fill("60");
  await expect(schedule.getByText(/Steps add up to 110%/)).toBeVisible();
  await schedule.getByRole("button", { name: "Save schedule" }).click();
  await page.getByRole("tab", { name: "Overview" }).click();
  const readiness = page.getByRole("region", { name: "Customer versions" });
  await expect(readiness.getByText(/Premium payment schedule: Steps add up to 110%/)).toBeVisible();
  await expect(readiness.getByText(/Comfort payment schedule: Steps add up/)).toHaveCount(0);
  await expect(readiness.getByText(/Balance is ₹0/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create customer version" })).toBeDisabled();
});

test("staff can preview and copy the selected family's link on a phone", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openBali(page, "Preview");
  await page.getByRole("combobox", { name: "Viewing as" }).click();
  await page.getByRole("option", { name: "Sunita Sharma" }).click();
  await expect(page).toHaveURL(/[?&]family=sunita(?:&|$)/);
  await page.getByRole("button", { name: "Copy link for Sunita Sharma" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/[?&]family=sunita(?:&|$)/);
});

test("payment validation flags the affected field and withholds invalid figures", async ({ page }) => {
  await openBali(page, "Costing");
  const schedule = page.getByRole("region", { name: "Payment schedule · Comfort" });
  const alert = schedule.getByRole("alert");
  const payments = schedule.getByRole("table", { name: "What each family pays" });
  const amount = schedule.getByRole("spinbutton", { name: "Amount · Step 2" });
  const balance = schedule.getByRole("textbox", { name: "Amount · Balance" });
  const label = schedule.getByRole("textbox", { name: "Label · Step 1" });
  const days = schedule.getByRole("spinbutton", { name: "Days · Step 2" });

  await expect(payments.getByRole("row", { name: /^Sharma family/ }).getByRole("cell", { name: /₹/ }).first()).toBeVisible();
  await amount.fill("85");
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await expect(amount).toHaveAccessibleDescription("Combined percentages must be 100% or less.");
  await expect(alert).toContainText("Steps add up to 110%");
  await expect(alert).toHaveCount(1);
  await expect(balance).toHaveValue("−10% (remaining)");
  await expect(balance).toHaveAttribute("aria-invalid", "true");
  await expect(schedule.getByText("Fix the schedule to see each family’s payments.")).toBeVisible();
  await expect(payments.getByRole("columnheader", { name: "Balance" })).toBeVisible();
  await expect(payments.getByRole("cell")).toHaveCount(0);

  await amount.fill("75");
  const warning = schedule.getByRole("status").filter({ hasText: "Balance is ₹0 for Sharma family" });
  await expect(warning).toHaveAttribute("data-tone", "warning");
  await expect(alert).toHaveCount(0);
  await expect(payments.getByRole("cell").first()).toBeVisible();

  await amount.fill("50");
  await label.fill("");
  await expect(label).toHaveAttribute("aria-invalid", "true");
  await expect(label).toHaveAccessibleDescription("Enter a payment label of 1 to 32 characters.");
  await expect(alert).toHaveAttribute("data-tone", "danger");
  await label.fill("To confirm");

  await days.fill("0");
  await expect(days).toHaveAccessibleDescription("Enter a valid due date or number of days.");
  await days.fill("5");
  await expect(days).toHaveAttribute("aria-invalid", "true");
  await expect(days).toHaveAccessibleDescription("This is due after the balance. Move it earlier or change the balance date.");
  await expect(alert).toHaveAttribute("data-tone", "danger");

  await schedule.getByRole("combobox", { name: "Due · Step 2" }).click();
  await page.getByRole("option", { name: "On a date", exact: true }).click();
  const date = schedule.getByRole("textbox", { name: "Due date · Step 2" });
  await date.focus();
  await date.fill("18/01/2027");
  await date.press("Tab");
  await expect(date).toHaveAttribute("aria-invalid", "true");
  await expect(date).toHaveAccessibleDescription("Due after the trip starts.");
  await expect(alert).toHaveCount(1);
  await expect(schedule.getByRole("button", { name: "Save schedule" })).toBeEnabled();
});
