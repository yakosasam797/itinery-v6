import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

test.skip(true, "Version F retired; maps to J since 5308be66");

test.beforeEach(async ({ page }) => {
  await page.goto("/proposal.html?version=f");
  await expect(
    page.getByRole("button", { name: "Continue latest draft", exact: true }),
  ).toBeVisible();
});
const openSample = async (page: Page) =>
  page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
const hasNoSeriousFindings = async (page: Page) => {
  const result = await new AxeBuilder({ page }).analyze();
  expect(
    result.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
};
const fits = async (page: Page) =>
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);

test("F uses the deployed v2 Sidebar with Queries selected and keeps the two-shell frame", async ({
  page,
}) => {
  const native = page.locator(".pf-native-sidebar .pt-sidebar");
  await expect(native).toBeVisible();
  await expect(native.locator(".pt-sidebar__lockup")).toHaveAttribute(
    "src",
    /paryatech-lockup/,
  );
  await expect(
    native.getByRole("button", { name: /^Queries/ }).first(),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".pe-sidebar-brand")).toHaveCount(0);
  const sidebar = (await native.boundingBox())!;
  const workspace = (await page.locator(".pt-shell-workspace").boundingBox())!;
  expect(workspace.x).toBeGreaterThan(sidebar.x + sidebar.width);
  await page
    .getByRole("button", { name: "Collapse sidebar", exact: true })
    .click();
  await expect(native).toHaveAttribute("data-collapsed", "true");
  await page
    .getByRole("button", { name: "Queries navigation", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Queries sections", exact: true })
    .getByRole("button", { name: "Visa", exact: true })
    .click();
  await expect(page.locator(".pf-query-list")).toContainText("Riya Kapoor");
  await expect(page.locator(".pf-query-list")).not.toContainText(
    "The Menon family",
  );
  await page
    .getByRole("button", { name: "Expand sidebar", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Main", exact: true })
    .getByRole("button", { name: /^Queries/ })
    .first()
    .click();
  await openSample(page);
  await expect(
    native.getByRole("button", { name: /^Queries/ }).first(),
  ).toHaveAttribute("aria-current", "page");
  await hasNoSeriousFindings(page);
  await page.screenshot({ path: "artifacts/proposal-f-shell.png" });
});

test("F expands vendor services inline and edits in modals while the right column stays on pricing", async ({
  page,
}) => {
  await openSample(page);
  await expect(page.locator(".pf-price-column input")).toHaveCount(0);
  await expect(
    page.getByRole("complementary", { name: "Proposal pricing summary" }),
  ).toContainText("85,700");
  const days = page.locator(".pf-day");
  await days
    .first()
    .getByRole("button", { name: "Show all services", exact: true })
    .click();
  await expect(days.first().locator(".pf-vendor-service")).toHaveCount(3);
  await days
    .first()
    .getByRole("button", {
      name: "Edit details for Airport to Ubud, at your pace",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Edit service",
    exact: true,
  });
  await dialog.getByLabel("Service title").fill("A smooth private arrival");
  await dialog.getByLabel("Vendor / supplier").fill("Bali Welcome Transfers");
  await dialog.getByLabel("Client price (INR)").fill("4000");
  await dialog.getByRole("button", { name: "Full image", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Add service image", exact: true })
    .click();
  const media = page.getByRole("dialog", {
    name: "Choose an image",
    exact: true,
  });
  await media
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await media.getByRole("button", { name: "Done", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(days.first().locator(".pf-vendor-list")).toContainText(
    "Bali Welcome Transfers",
  );
  await expect(days.first().locator(".pf-vendor-list")).toContainText(
    "A smooth private arrival",
  );
  await expect(page.locator(".pf-total")).toContainText("86,500");
  await days
    .first()
    .getByRole("button", {
      name: "Edit details for A smooth private arrival",
      exact: true,
    })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Full image", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByLabel("Service title").fill("Discard this title");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(days.first()).not.toContainText("Discard this title");
  await page.reload();
  await openSample(page);
  await expect(
    page.getByRole("button", {
      name: /Edit service: A smooth private arrival/,
    }),
  ).toBeVisible();
  await fits(page);
});

test("F adds a vendor offering to its chosen day and previews the inline vendor list", async ({
  page,
}) => {
  await openSample(page);
  await page
    .getByRole("button", { name: "Add service to day 2", exact: true })
    .click();
  const picker = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await picker.getByRole("button", { name: /Stay Hotels/ }).click();
  await picker
    .getByRole("combobox", { name: "Budget", exact: true })
    .selectOption("Premium");
  await picker
    .getByRole("button", {
      name: "Add service: Alaya Resort Ubud",
      exact: true,
    })
    .click();
  const day = page.locator(".pf-day").nth(1);
  await expect(
    day.getByRole("button", { name: "Hide services", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(day.locator(".pf-vendor-list")).toContainText(
    "Alaya Resort Ubud",
  );
  await expect(page.locator(".pf-price-column")).toContainText("97,700");
  await hasNoSeriousFindings(page);
  await page.screenshot({ path: "artifacts/proposal-f-vendor-services.png" });
});

test("F wraps supplier cards across viewport sizes and recovers unavailable images", async ({
  page,
}) => {
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("parya.proposals.v1")!);
    records[0].days[0].services[0].image =
      "/proposal-media/unavailable-image.jpg";
    records[0].days[0].services[0].optional = true;
    localStorage.setItem("parya.proposals.v1", JSON.stringify(records));
  });
  await page.reload();
  await openSample(page);
  const day = page.locator(".pf-day").first();
  await day
    .getByRole("button", { name: "Show all services", exact: true })
    .click();
  const cards = day.locator(".pf-vendor-service");
  await expect(cards).toHaveCount(3);
  await expect(cards.first().locator(".pf-service-placeholder")).toBeVisible();
  await expect(cards.first()).toContainText("Optional");
  await expect(cards.first()).toContainText("Excluded from total");
  await expect(cards.nth(1).locator(".pf-service-cover > img")).toBeVisible();

  for (const width of [1849, 1440, 1280, 820, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    const geometry = await day.locator(".pf-vendor-list").evaluate((list) => {
      const bounds = list.getBoundingClientRect();
      return {
        fits: list.scrollWidth <= list.clientWidth,
        cards: Array.from(list.children).map((card) => {
          const rect = card.getBoundingClientRect();
          return {
            x: rect.x,
            y: rect.y,
            fits:
              rect.left >= bounds.left - 1 &&
              rect.right <= bounds.right + 1 &&
              card.scrollWidth <= card.clientWidth,
          };
        }),
      };
    });
    expect(geometry.fits).toBe(true);
    expect(geometry.cards.every((card) => card.fits)).toBe(true);
    if (width >= 1440) expect(geometry.cards[0].y).toBe(geometry.cards[1].y);
    if (width === 390) {
      expect(geometry.cards[0].x).toBe(geometry.cards[1].x);
      expect(geometry.cards[1].y).toBeGreaterThan(geometry.cards[0].y);
    }
    await fits(page);
  }
  await cards
    .first()
    .getByRole("button", { name: /Change image/ })
    .click();
  const media = page.getByRole("dialog", {
    name: "Choose an image",
    exact: true,
  });
  await media
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await media.getByRole("button", { name: "Done", exact: true }).click();
  await expect(cards.first().locator(".pf-service-cover > img")).toBeVisible();
  await expect(cards.first().locator(".pf-service-placeholder")).toHaveCount(0);
  await hasNoSeriousFindings(page);
});

test("F creates from a query in modals, retaining requirements and upfront detail mode", async ({
  page,
}) => {
  await page
    .getByRole("button", {
      name: "Create proposal for Aarav & Meera Shah",
      exact: true,
    })
    .click();
  const start = page.getByRole("dialog", {
    name: "Create a proposal",
    exact: true,
  });
  await start.getByRole("button", { name: /Create from scratch/ }).click();
  const setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await setup.getByLabel("Proposal title").fill("A considered Bali escape");
  await setup.getByLabel("Return date").fill("2027-02-16");
  await setup.getByLabel("Departure city").fill("Bengaluru");
  await setup.getByLabel("Client email").fill("aarav@example.com");
  await setup
    .getByLabel("Preferences / special requests")
    .fill("Vegetarian meals; a relaxed pace.");
  await setup.getByRole("button", { name: /Advanced itinerary/ }).click();
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await expect(page.locator(".pf-day")).toHaveCount(3);
  await expect(
    page.getByRole("group", { name: "Itinerary detail level" }),
  ).toHaveCount(0);
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("parya.proposals.v1")!)[0],
  );
  expect(saved.queryId).toBe("Q-2048");
  expect(saved.editMode).toBe("Advanced");
  expect(saved.requirements.departureCity).toBe("Bengaluru");
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  const preview = page.getByRole("dialog", {
    name: "Prepare the client proposal",
    exact: true,
  });
  await expect(
    preview.getByRole("complementary", { name: "Draft suggestions" }),
  ).toContainText("You can open client preview at any time.");
  await preview
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  const client = page.getByRole("dialog", {
    name: "Client preview",
    exact: true,
  });
  await expect(client).toBeVisible();
  await expect(client.locator(".pe-travel-day")).toHaveCount(3);
  await expect(
    page.getByText("Complete before client review", { exact: true }),
  ).toHaveCount(0);
});

test("F reuses an existing proposal without changing its original", async ({
  page,
}) => {
  const before = await page.evaluate(
    () => JSON.parse(localStorage.getItem("parya.proposals.v1")!)[0],
  );
  await page
    .getByRole("button", {
      name: "Create proposal for The Menon family",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Use an existing proposal/ }).click();
  const templates = page.getByRole("dialog", {
    name: "Use an existing proposal",
    exact: true,
  });
  await templates
    .getByRole("button", { name: /A little closer to paradise/ })
    .click();
  const setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await expect(setup.getByLabel("Client / lead traveler")).toHaveValue(
    "The Menon family",
  );
  await setup.getByLabel("Destination / route").fill("Kyoto, Japan");
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  const after = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("parya.proposals.v1")!),
  );
  expect(after).toHaveLength(2);
  expect(after.find((p: { id: string }) => p.id === before.id)).toEqual(before);
  expect(after[0].days[0].id).not.toBe(before.days[0].id);
  expect(after[0].days[0].services[0].id).not.toBe(
    before.days[0].services[0].id,
  );
  await expect(page.locator(".pf-proposal-heading")).toContainText(
    "The Menon family",
  );
});

test("F calculates overall and per-service markup, excludes optional items, and protects private details", async ({
  page,
}) => {
  await openSample(page);
  await page
    .getByRole("button", { name: "Continue to pricing", exact: true })
    .click();
  const pricing = page.getByRole("dialog", {
    name: "Pricing & terms",
    exact: true,
  });
  await pricing.getByLabel("Agency markup (%)", { exact: true }).fill("10");
  await pricing.getByLabel("Tax (%)", { exact: true }).fill("18");
  await expect(pricing.locator(".pf-pricing-live>strong")).toHaveText(
    /1,11,239/,
  );
  await pricing.getByLabel("Apply agency markup").selectOption("service");
  await pricing
    .getByLabel("Markup percent for Airport to Ubud, at your pace", {
      exact: true,
    })
    .fill("10");
  await expect(pricing.locator(".pf-pricing-live>strong")).toHaveText(
    /1,01,504/,
  );
  await pricing
    .getByRole("button", { name: "Save & preview", exact: true })
    .click();
  const preview = page.getByRole("dialog", {
    name: "Prepare the client proposal",
    exact: true,
  });
  await preview
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  const client = page.getByRole("dialog", {
    name: "Client preview",
    exact: true,
  });
  await expect(client.locator(".pe-travel-document")).not.toContainText(
    "Agency markup",
  );
  await expect(client.locator(".pe-travel-quote")).toContainText("1,01,504");
  await client
    .getByRole("button", { name: "Review & accept", exact: true })
    .click();
  const acceptance = page.getByRole("dialog", {
    name: "Accept this proposal?",
    exact: true,
  });
  await acceptance.getByLabel("Your full name").fill("Aarav Shah");
  await acceptance.getByRole("checkbox").check();
  await acceptance
    .getByRole("button", { name: "Confirm acceptance", exact: true })
    .click();
  await expect(
    client.getByRole("heading", { name: "Proposal accepted", exact: true }),
  ).toBeVisible();
});

test("F handles mobile navigation, service modals, and the fixed workspace footer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Open application navigation", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog", { name: "Application navigation", exact: true })
      .locator(".pt-sidebar"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close application navigation", exact: true })
    .click();
  await openSample(page);
  await fits(page);
  await page
    .getByRole("button", { name: "Show all services", exact: true })
    .first()
    .click();
  await hasNoSeriousFindings(page);
  await page.screenshot({ path: "artifacts/proposal-f-mobile.png" });
  const footer = (await page.locator(".pf-workspace-footer").boundingBox())!;
  expect(footer.y + footer.height).toBeLessThanOrEqual(844);
  await page
    .getByRole("button", {
      name: /Edit service: Airport to Ubud, at your pace/,
    })
    .click();
  const service = page.getByRole("dialog", {
    name: "Edit service",
    exact: true,
  });
  await expect(service.getByLabel("Service title")).toBeVisible();
  await hasNoSeriousFindings(page);
  await service.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  const preview = page.getByRole("dialog", {
    name: "Prepare the client proposal",
    exact: true,
  });
  await preview
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  const client = page.getByRole("dialog", {
    name: "Client preview",
    exact: true,
  });
  await expect(
    client.getByRole("button", { name: "Review & accept", exact: true }),
  ).toBeVisible();
  await hasNoSeriousFindings(page);
  await page.screenshot({ path: "artifacts/proposal-f-client-mobile.png" });
});

test("F records a client change request and exports only a self-contained customer document", async ({
  page,
}) => {
  await openSample(page);
  await page
    .getByRole("button", { name: /Edit service: Airport to Ubud/ })
    .click();
  const edit = page.getByRole("dialog", { name: "Edit service", exact: true });
  await edit
    .getByLabel("Internal operations note")
    .fill("PRIVATE supplier negotiation 918273");
  await edit.getByRole("button", { name: "Save service", exact: true }).click();
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  const client = page.getByRole("dialog", {
    name: "Client preview",
    exact: true,
  });
  const downloadPromise = page.waitForEvent("download");
  await client
    .getByRole("button", { name: "Download HTML", exact: true })
    .click();
  const download = await downloadPromise;
  const html = await readFile((await download.path())!, "utf8");
  expect(html).not.toContain("PRIVATE supplier");
  expect(html).not.toContain("internalNote");
  expect(html).toContain("data:image/");
  expect(html).toContain("base64,");
  expect(html).toContain("85,700");
  await client
    .getByRole("button", { name: "Request a change", exact: true })
    .click();
  const changes = page.getByRole("dialog", {
    name: "Request a change",
    exact: true,
  });
  await changes.getByLabel("Your full name").fill("Meera Shah");
  await changes
    .getByLabel("What would you like to change?")
    .fill("One extra night by the sea, please.");
  await changes
    .getByRole("button", { name: "Save change request", exact: true })
    .click();
  await expect(
    client.getByRole("heading", { name: "Changes requested", exact: true }),
  ).toBeVisible();
  await expect(client).toContainText("One extra night by the sea, please.");
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("parya.proposals.v1")!)[0],
  );
  expect(saved.revision.name).toBe("Meera Shah");
});

test("F creates a standalone visa through modals and supports a client decline", async ({
  page,
}) => {
  await page
    .getByRole("button", {
      name: "Create proposal for Riya Kapoor",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Create from scratch/ }).click();
  const setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await expect(setup.getByLabel("Return date")).toHaveCount(0);
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await page.getByRole("button", { name: "Add service", exact: true }).click();
  const picker = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await picker
    .getByRole("button", { name: "Custom service", exact: true })
    .click();
  await picker.getByLabel("Service title").fill("Dubai tourist visa");
  await picker.getByLabel("Client price (INR)").fill("8500");
  await picker
    .getByLabel("Client description")
    .fill(
      "30-day visa. Processing and documents subject to supplier confirmation.",
    );
  await picker
    .getByRole("button", { name: "Add visa service", exact: true })
    .click();
  await expect(page.locator(".pf-day")).toHaveCount(1);
  await expect(page.locator(".pf-total")).toContainText("8,500");
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  const client = page.getByRole("dialog", {
    name: "Client preview",
    exact: true,
  });
  await client
    .getByRole("button", { name: "Decline proposal", exact: true })
    .click();
  const decline = page.getByRole("dialog", {
    name: "Decline this proposal?",
    exact: true,
  });
  await decline.getByLabel("Your full name").fill("Riya Kapoor");
  await decline.getByRole("checkbox").check();
  await decline
    .getByRole("button", { name: "Confirm decline", exact: true })
    .click();
  await expect(
    client.getByRole("heading", { name: "Proposal declined", exact: true }),
  ).toBeVisible();
});
