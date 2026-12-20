import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const storageKey = "parya.proposals.h.v1";
async function open(page: Page) {
  await page.goto("/proposal.html?version=i&section=Overview");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
}
async function section(page: Page, name: string) {
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name, exact: true })
    .click();
}

for (const version of ["i", "j"]) {
  test(`${version.toUpperCase()} uses the shell breadcrumb to return to proposals and guards unsaved costing`, async ({
    page,
  }) => {
    test.skip(version === "i", "Version I retired; maps to J since 5308be66");
    await page.goto(`/proposal.html?version=${version}&section=Costing`);
    await page
      .getByRole("button", { name: "Continue latest draft", exact: true })
      .click();
    const breadcrumb = page.getByRole("navigation", {
      name: "Breadcrumb",
      exact: true,
    });
    const proposals = breadcrumb.getByRole("link", {
      name: "Proposals",
      exact: true,
    });
    await expect(breadcrumb).toBeVisible();
    await expect(breadcrumb).toContainText("Independent request");
    await expect(page.locator(".pi-breadcrumb")).toHaveCount(0);
    await expect(page.locator(".pi-record-header")).not.toContainText(
      "Saved locally",
    );
    await expect(proposals).toHaveAttribute(
      "href",
      `/proposal.html?version=${version}&view=proposals`,
    );

    await expect(
      page.getByRole("heading", { name: "Price summary", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("complementary", { name: "Client quote", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Service costs", exact: true }),
    ).toBeVisible();
    await page.getByLabel("Agency markup (%)", { exact: true }).fill("12");
    const recordUrl = page.url();
    await proposals.click();
    const guard = page.getByRole("dialog", {
      name: "Leave unsaved costing changes?",
      exact: true,
    });
    await expect(guard).toBeVisible();
    await guard
      .getByRole("button", { name: "Keep editing", exact: true })
      .click();
    await expect(page).toHaveURL(recordUrl);
    await expect(
      page.getByLabel("Agency markup (%)", { exact: true }),
    ).toHaveValue("12");
    await proposals.click();
    await guard
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    await expect(page).not.toHaveURL(/proposal=/);
    await expect(
      page.getByRole("region", { name: "Saved proposals", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Proposals/, pressed: true }),
    ).toBeVisible();

    await page.goto(`/proposal.html?version=${version}&view=proposals`);
    await expect(
      page.getByRole("button", { name: /^Proposals/, pressed: true }),
    ).toBeVisible();
  });
}

test("I overview has the proposal card, hover options, rooms, versions and the H comparison", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await open(page);
  await expect(
    page.getByRole("region", { name: "Proposal overview", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Trip requirements", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Travellers and rooms", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Client quote" }),
  ).toContainText("85,700");
  await page
    .getByRole("button", { name: "Proposal options", exact: true })
    .hover();
  await expect(
    page.getByRole("menuitem", { name: "Costing & terms", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("menuitem", { name: "Costing & terms", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Proposal costing", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Version H Complete proposal workflow",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Every arrangement, one clear price.",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Version I Proposal overview & costing",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("region", { name: "Proposal costing", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/version=i/);
});

test("I costing edits unit rates in the page, switches categories and saves tax and terms without preview popups", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await open(page);
  await section(page, "Costing");
  const tabs = page.getByRole("tablist", { name: "Cost categories" });
  await expect(tabs.getByRole("tab")).toHaveCount(6);
  await tabs.getByRole("tab", { name: /Transport/ }).click();
  await page
    .getByRole("button", {
      name: "Edit rate for Airport to Ubud, at your pace",
      exact: true,
    })
    .click();
  await page
    .getByRole("combobox", { name: "Pricing basis", exact: true })
    .selectOption("Per vehicle");
  await page.getByLabel("Unit client rate (INR)", { exact: true }).fill("1000");
  await page.getByLabel("Quantity", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Save rate", exact: true }).click();
  await expect(
    page.getByRole("complementary", { name: "Client quote" }),
  ).toContainText("85,500");
  await page.getByLabel("Agency markup (%)", { exact: true }).fill("10");
  await page.getByLabel("Tax (%)", { exact: true }).fill("5");
  await expect(
    page.getByRole("complementary", { name: "Client quote" }),
  ).toContainText("98,753");
  await page
    .getByRole("button", { name: "Save pricing & terms", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Pricing & terms saved");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Tax (%)", { exact: true })).toHaveValue("5");
  await expect(
    page.getByRole("complementary", { name: "Client quote" }),
  ).toContainText("98,753");
  await page.getByRole("tab", { name: /Flights/ }).click();
  await expect(
    page.getByText("No flights to price yet", { exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: /Activities/ }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Included");
});

test("I custom costs, activity history and customer versions stay on the same record", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await open(page);
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    rows[0].operations.notes.push({
      id: "prior-note",
      at: new Date().toISOString(),
      text: "Confirm the airport pickup with the team.",
    });
    localStorage.setItem(key, JSON.stringify(rows));
  }, storageKey);
  await page.reload();
  await section(page, "Costing");
  await page
    .getByRole("button", { name: "Add custom cost", exact: true })
    .click();
  await page.getByLabel("Cost name", { exact: true }).fill("Travel insurance");
  await page.getByLabel("Client amount (INR)", { exact: true }).fill("2500");
  await page.getByRole("button", { name: "Add cost", exact: true }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Travel insurance");
  await expect(
    page.getByRole("complementary", { name: "Client quote" }),
  ).toContainText("88,200");
  await section(page, "Activity");
  await expect(
    page.getByRole("heading", { name: "Activity", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Team notes", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Team note", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Proposal history", exact: true }),
  ).toContainText("Added custom cost: Travel insurance");
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Proposal history", exact: true }),
  ).toContainText("Added custom cost: Travel insurance");
  await section(page, "Overview");
  await page
    .getByRole("button", { name: "Create version", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Customer version 1", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close Customer version 1", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Review version 1", exact: true }),
  ).toBeVisible();
  const record = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    storageKey,
  );
  expect(record.operations.versions[0].document.quotedPrice).toBe(88200);
  expect(JSON.stringify(record.operations.versions[0].document)).not.toContain(
    "Confirm the airport pickup",
  );
});

test("I keyboard navigation and responsive pages remain accessible", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await open(page);
  for (const name of ["Overview", "Costing", "Activity"]) {
    await section(page, name);
    const axe = await new AxeBuilder({ page })
      .include(".pi-shell .pt-shell-content")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
  }
  await section(page, "Costing");
  await page.getByRole("tab", { name: /Hotels/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Transport/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 950 });
    for (const name of ["Overview", "Costing", "Activity"]) {
      await section(page, name);
      expect(
        await page
          .locator(".pi-page")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
});

test("I keeps unfinished costing changes until saved or explicitly discarded", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await open(page);
  await section(page, "Costing");
  await page.getByLabel("Tax (%)", { exact: true }).fill("12");
  await section(page, "Overview");
  const dialog = page.getByRole("dialog", {
    name: "Leave unsaved costing changes?",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(page.getByLabel("Tax (%)", { exact: true })).toHaveValue("12");
  await section(page, "Overview");
  await dialog
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Proposal overview", exact: true }),
  ).toBeVisible();
  await section(page, "Costing");
  await expect(page.getByLabel("Tax (%)", { exact: true })).toHaveValue("0");
});

test("I room quantities, optional lines and explicit no-charge rates reconcile", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await open(page);
  await section(page, "Costing");
  const edit = page.getByRole("button", {
    name: "Edit rate for Check in to Alaya Resort Ubud",
    exact: true,
  });
  await edit.click();
  await page
    .getByRole("combobox", { name: "Pricing basis", exact: true })
    .selectOption("Per room");
  await page.getByLabel("Unit client rate (INR)", { exact: true }).fill("100");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await page.getByLabel("To day", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Save rate", exact: true }).click();
  const quote = page.getByRole("complementary", { name: "Client quote" });
  await expect(quote).toContainText("62,100");
  await edit.click();
  await page
    .getByLabel("Optional service · exclude from quote", { exact: true })
    .check();
  await page.getByRole("button", { name: "Save rate", exact: true }).click();
  await expect(quote).toContainText("61,700");
  await edit.click();
  await page
    .getByLabel("Optional service · exclude from quote", { exact: true })
    .uncheck();
  await page
    .getByRole("combobox", { name: "Rate status", exact: true })
    .selectOption("Unpriced");
  await page.getByRole("button", { name: "Save rate", exact: true }).click();
  await expect(quote).toContainText("Awaiting rates");
  await section(page, "Overview");
  await expect(
    page.getByRole("button", { name: "Create version", exact: true }),
  ).toBeDisabled();
  await section(page, "Costing");
  await edit.click();
  await page
    .getByRole("combobox", { name: "Rate status", exact: true })
    .selectOption("Included at no charge");
  await page.getByRole("button", { name: "Save rate", exact: true }).click();
  await expect(quote).toContainText("61,700");
  await expect(quote).not.toContainText("Awaiting rates");
});

test("I visual review captures overview, costing, activity and phone layouts", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await open(page);
  for (const name of ["Overview", "Costing", "Activity"]) {
    await section(page, name);
    await page.screenshot({
      path: `artifacts/proposal-i-${name.toLowerCase()}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await section(page, "Overview");
  await page.screenshot({
    path: "artifacts/proposal-i-phone.png",
    fullPage: true,
  });
  await section(page, "Costing");
  await page
    .getByRole("button", {
      name: "Edit rate for Check in to Alaya Resort Ubud",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Save rate", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "artifacts/proposal-i-phone-rate.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Save rate", exact: true }).click();
  await page
    .getByRole("button", { name: "Save pricing & terms", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "artifacts/proposal-i-phone-terms.png",
    fullPage: true,
  });
});
