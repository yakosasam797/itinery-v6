import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const base = process.env.PARYA_TEST_LAB === "1" ? "/itinerary" : "";
const studio = `${base}/proposal.html?version=n`;
const capture = process.env.PARYA_CAPTURE_CLIENT_VIEW === "1" ? resolve(process.cwd(), "../../.shots/v4b-client-view") : undefined;
const examples = [
  { layout: "trip-guide", label: "Trip guide · Bali" },
  { layout: "heritage-atlas", label: "Heritage atlas · Rajasthan" },
  { layout: "journey-rajasthan", label: "Journey atlas · Rajasthan" },
  { layout: "journey-bali", label: "Journey atlas · Bali" },
];

async function seedSparseProposal(page: Page, severalStops = false) {
  await page.goto(`${studio}&section=Overview`);
  return page.evaluate(async ({ base, severalStops }) => {
    const modelPath = `${base}/src/proposal/l-model.ts`;
    const queryPath = `${base}/src/proposal/l-query-pipeline-model.ts`;
    const { newOperationalProposal, operationsStorageKey } = await import(modelPath) as typeof import("../site/src/proposal/l-model");
    const { seedPipeline } = await import(queryPath) as typeof import("../site/src/proposal/l-query-pipeline-model");
    const query = seedPipeline().find(({ client }) => client === "Unnamed caller")!;
    const proposal = newOperationalProposal({ ...query, nights: severalStops ? 5 : 0 });
    if (severalStops) {
      proposal.days = proposal.days.map((day, index) => index === 0 ? day : { ...day, location: "Gulmarg", title: "" });
    }
    proposal.customerLayout = "heritage-atlas";
    localStorage.setItem(operationsStorageKey, JSON.stringify([proposal]));
    return { id: proposal.id, title: proposal.title };
  }, { base, severalStops });
}

async function chooseContent(page: Page, label: string) {
  await page.getByRole("button", { name: /^Preview content:/ }).click();
  await page.getByRole("menuitemradio", { name: label, exact: true }).click();
  await expect(page.getByRole("button", { name: `Preview content: ${label}`, exact: true })).toBeFocused();
}

for (const theme of ["light", "dark"] as const) {
  test(`staff can switch between the draft and all four examples in ${theme}`, async ({ page, context }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    const draft = await seedSparseProposal(page);
    await page.goto(`${studio}&proposal=${draft.id}&section=Preview&theme=light&themeMode=light`);
    const openClient = page.getByRole("button", { name: "Open client preview" });
    await openClient.waitFor({ timeout: 30_000 });
    await page.evaluate((theme) => postMessage({ type: "paryatech:theme", theme, mode: theme }, location.origin), theme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const errors: string[] = [];
    const [client] = await Promise.all([
      context.waitForEvent("page").then((tab) => {
        tab.on("pageerror", (error) => errors.push(error.message));
        tab.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
        return tab;
      }),
      openClient.click(),
    ]);
    await client.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    const article = client.locator(".cx-itinerary");
    const toolbar = client.locator(".customer-preview-canvas__toolbar");
    const device = toolbar.getByRole("radiogroup", { name: "Preview device" });
    await client.waitForURL(/customerPreview=1/);
    const draftUrl = client.url();
    await expect(client.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(article).toHaveAttribute("data-theme", "light");
    await expect(toolbar.getByRole("link", { name: "Back to proposal preview" })).toHaveAttribute("href", /section=Preview/);
    await expect(article.getByRole("button", { name: /^Preview content:/ })).toHaveCount(0);
    await expect(toolbar.getByRole("button", { name: "Preview content: This proposal" })).toBeVisible();
    await toolbar.getByRole("button", { name: "Preview content: This proposal" }).click();
    await expect(client.getByRole("group", { name: "Example proposals", exact: true }).getByRole("menuitemradio")).toHaveCount(4);
    await client.keyboard.press("Escape");

    for (const { layout, label } of [{ layout: "heritage-atlas", label: "This proposal" }, ...examples]) {
      const sparse = label === "This proposal";
      if (!sparse) await chooseContent(client, label);
      await expect(article).toHaveAttribute("data-customer-template", layout);
      const coverTitle = article.getByRole("heading", { level: 1 });
      if (sparse) {
        // Same as the builder canvas: a draft with no itinerary yet shows the template example, flagged for staff.
        await expect(client.getByText("Example content · your itinerary will replace this")).toBeVisible();
        await expect(coverTitle).not.toHaveText(draft.title);
        await expect(article).not.toContainText("Unnamed caller");
        expect(await article.locator("article.cx-day").count()).toBeGreaterThan(1);
      } else {
        await expect(coverTitle).not.toHaveText(draft.title);
        await expect(article.locator(".cx-cover .cx-picture img").first()).toBeVisible();
        expect(await article.locator("article.cx-day").count()).toBeGreaterThan(1);
      }

      for (const width of ["Desktop", "Mobile"] as const) {
        const control = device.getByRole("radio", { name: width });
        await control.click();
        await expect(control).toBeChecked();
        await expect.poll(() => article.evaluate((node) => node.clientWidth)).toBeGreaterThanOrEqual(width === "Desktop" ? 1024 : 388);
        if (width === "Mobile") await expect.poll(() => article.evaluate((node) => node.clientWidth)).toBeLessThanOrEqual(392);
        await article.locator(".cx-cover").evaluate((cover) => window.scrollTo(0, Math.ceil(cover.getBoundingClientRect().bottom + scrollY) + 8));
        const headerPdf = article.locator(".cx-header .cx-pdf-icon");
        await expect(headerPdf).toBeAttached();
        if (width === "Desktop") await expect(headerPdf).toBeVisible();
        else await expect(headerPdf).toBeHidden();
        await client.evaluate(() => window.scrollTo(0, 0));
        expect(await article.evaluate((node) => node.scrollWidth <= node.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const optionCards = article.locator(".cx-cover .cx-option");
        expect(await optionCards.evaluateAll((cards) => cards.every((card) => card.scrollWidth <= card.clientWidth + 1))).toBe(true);
        if (capture) {
          await mkdir(capture, { recursive: true });
          await article.locator("img").evaluateAll(async (images) => {
            await document.fonts.ready;
            await Promise.allSettled(images.map((image) => {
              const photo = image as HTMLImageElement;
              photo.loading = "eager";
              return photo.decode();
            }));
          });
          await client.screenshot({ path: `${capture}/${sparse ? "this-proposal" : layout}-${width.toLowerCase()}-${theme}.png`, fullPage: true, animations: "disabled" });
        }
      }
    }

    const option = article.getByRole("radiogroup", { name: "Choose your option" }).first().getByRole("radio", { name: /Premium/ });
    await option.locator("..").click();
    await expect(option).toBeChecked();
    await chooseContent(client, "This proposal");
    await expect(client.getByText("Example content · your itinerary will replace this")).toBeVisible();
    await expect(device.getByRole("radio", { name: "Mobile" })).toBeChecked();
    expect(client.url()).toBe(draftUrl);
    expect(errors).toEqual([]);
  });
}

test("each sparse template fits a phone and customer example links have no staff toolbar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { id } = await seedSparseProposal(page);
  const article = page.locator(".cx-itinerary");
  for (const { layout } of examples) {
    await page.goto(`${studio}&customerPreview=1&proposal=${id}&previewLayout=${layout}`);
    await expect(article).toHaveAttribute("data-customer-template", layout);
    await expect(article.locator(".cx-stops[data-single] .cx-stop-art")).toBeVisible();
    await expect(article).not.toContainText("Unnamed caller");
    expect(await article.evaluate((node) => node.scrollWidth <= node.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }

  const multiStop = await seedSparseProposal(page, true);
  for (const { layout } of examples) {
    await page.goto(`${studio}&customerPreview=1&proposal=${multiStop.id}&previewLayout=${layout}`);
    await expect(article.locator(".cx-stops .cx-stop-art")).toHaveCount(2);
    await expect(article.getByRole("link", { name: /Gulmarg 5 days$/ })).toBeVisible();
    await expect(article.locator("#itinerary article")).toHaveCount(1);
    await expect(article.getByText("Days 1–6 · Srinagar → Gulmarg · Details coming soon")).toBeVisible();
    await expect(article.getByRole("group", { name: "Filter itinerary days" })).toHaveCount(0);
    await expect(article.getByRole("button", { name: "Next day" })).toHaveCount(0);
    await expect(article.locator("#day-2")).toBeAttached();
  }

  await page.goto(`${studio}&customerPreview=1&examplePreview=heritage-atlas`);
  await expect(article).toHaveAttribute("data-customer-template", "heritage-atlas");
  await expect(page.getByRole("button", { name: /^Preview content:/ })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "Preview device" })).toHaveCount(0);

  await page.goto(`${base}/proposal.html?version=m&customerPreview=1&proposal=${multiStop.id}`);
  await expect(article).toBeVisible();
  await expect(page.getByRole("button", { name: /^Preview content:/ })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "Preview device" })).toBeVisible();
});

test("copied draft and family links open the customer view without staff controls", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${studio}&view=proposals`);
  await page.getByRole("row").filter({ hasText: "Bali" }).first().click();
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const links = page.getByRole("region", { name: "Draft preview links" });
  const customer = await context.newPage();

  for (const [label, family] of [["Copy preview link", null], ["Copy link for Sunita Sharma", "sunita"]] as const) {
    await links.getByRole("button", { name: label, exact: true }).click();
    const href = await page.evaluate(() => navigator.clipboard.readText());
    const url = new URL(href);
    expect(url.searchParams.get("staff")).toBeNull();
    expect(url.searchParams.get("family")).toBe(family);
    await customer.goto(href);
    await expect(customer.locator("main.cx-public .cx-itinerary")).toBeVisible();
    await expect(customer.getByRole("link", { name: "Back to proposal preview" })).toHaveCount(0);
    await expect(customer.getByRole("button", { name: /^Preview content:/ })).toHaveCount(0);
    await expect(customer.getByRole("radiogroup", { name: "Preview device" })).toHaveCount(0);
    if (family) await expect(customer.locator("#payments [data-picked]"))
      .toContainText("Sunita Sharma pays in total");
  }
});

test("unnamed queries leave traveller names blank in the creation form", async ({ page }) => {
  await page.goto(studio);
  await page.locator(".pt-kanban-card").filter({ hasText: "QRY-1119" }).click();
  await page.getByRole("button", { name: /^Create from scratch/ }).click();
  const form = page.getByRole("form", { name: "Trip requirements" });
  const lead = form.getByLabel("Client / lead traveller");
  await expect(lead).toHaveValue("");
  await expect(lead).toHaveAttribute("required", "");
  await expect(form.getByLabel("Adult 1 name")).toHaveValue("");
  await expect(form.getByLabel("Family name (optional)")).toHaveValue("Family 1");
  await expect(form.getByLabel("Payment reminders to")).toHaveText("Adult 1");
  await expect(form.getByLabel("Trip preferences")).not.toHaveValue(/Unnamed caller/);
  await form.getByRole("button", { name: "Create proposal" }).click();
  await expect(lead).toHaveAttribute("aria-invalid", "true");
});
