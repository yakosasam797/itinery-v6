import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const previews = [
  { id: "trip-guide", label: "Trip guide", title: "Bali, from the coast to Ubud", total: "₹1,28,400", days: 6 },
  { id: "heritage-atlas", label: "Heritage atlas", title: "Rajasthan, through its arches", total: "₹1,72,200", days: 9 },
  { id: "journey-rajasthan", label: "Journey atlas · Rajasthan", title: "Across Rajasthan, from forts to lakes", total: "₹1,72,200", days: 9 },
  { id: "journey-bali", label: "Journey atlas · Bali", title: "Bali, from the coast to Ubud", total: "₹1,28,400", days: 6 },
] as const;

const customerRoute = "/proposal.html?version=m&customerPreview=1";
const brandKey = "parya.brandkit.v1";
const privateData = /\b(?:costing|suppliers?|vendors?|markup|margin|rate[- ]card)\b|Bali Family Stays|Ubud Nature Hospitality|Valley Family Hospitality|Bali Private Transport|Bali Culture Hosts|Bali Family Activities|Bali Air Quote Desk|38,400|4,608|PRIVATE_OPERATION_NOTE|saved party/i;
const forbidden = new RegExp(`\\b(?:proposal|services?)\\b|${privateData.source}`, "i");
const capture = process.env.PARYA_CAPTURE_CUSTOMER_TEMPLATES === "1"
  ? resolve(process.cwd(), "../../.shots/templates-build") : undefined;
const example = (id: string) => `${customerRoute}&examplePreview=${id}`;

async function fontsAndPhotos(page: Page) {
  await page.locator("[data-customer-template]").waitFor();
  const failures = await page.locator("[data-customer-template] img").evaluateAll(async (elements) => {
    await document.fonts.ready;
    return (await Promise.all(elements.map(async (element) => {
      const image = element as HTMLImageElement;
      image.loading = "eager";
      try { await image.decode(); return ""; }
      catch { return image.currentSrc || image.src; }
    }))).filter(Boolean);
  });
  expect(failures).toEqual([]);
}

async function desktopCoverReady(page: Page) {
  const cover = page.locator("[data-customer-template] .cx-cover img[fetchpriority=high]").first();
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.currentSrc)).toMatch(/-(960|1100)\.webp$/);
  await fontsAndPhotos(page);
}

async function preparePrint(page: Page) {
  const desktop = page.viewportSize()!.width >= 1024;
  if (desktop) {
    await page.locator(".cx-cover").evaluate((cover) => {
      window.scrollTo(0, Math.ceil(cover.getBoundingClientRect().bottom + window.scrollY) + 8);
    });
  }
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const frame = document.querySelector<HTMLIFrameElement>(".customer-itinerary-print-frame");
      if (!frame?.contentWindow) return;
      observer.disconnect();
      frame.contentWindow.print = () => { frame.dataset.printRequested = "true"; };
    });
    observer.observe(document.body, { childList: true });
  });
  const control = desktop ? ".cx-header button" : ".cx-footer-pdf button";
  await page.locator(control).and(page.getByRole("button", { name: "Save as PDF", exact: true })).click();
  await expect(page.locator(".customer-itinerary-print-frame")).toHaveAttribute("data-print-requested", "true");
  await page.emulateMedia({ media: "print" });
  return page.frameLocator(".customer-itinerary-print-frame").locator("[data-customer-template]");
}

async function savePrintedPdf(page: Page, path: string, expectBrandFonts = false) {
  const html = await page.locator(".customer-itinerary-print-frame").evaluate((element: HTMLIFrameElement) =>
    "<!doctype html>" + element.contentDocument!.documentElement.outerHTML);
  const printed = await page.context().newPage();
  try {
    await printed.emulateMedia({ media: "print" });
    const uri = new URL("customer-print-check.html", page.url()).href;
    await printed.route(uri, (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
    await printed.goto(uri);
    await fontsAndPhotos(printed);
    if (expectBrandFonts) await assertBrandFonts(printed);
    await printed.pdf({ path, format: "A4", printBackground: true, preferCSSPageSize: true });
  } finally {
    await printed.close();
  }
}

async function assertBrandFonts(page: Page) {
  expect(await page.evaluate(() => ["Satoshi", "Clash Display"].every((family) =>
    [...document.fonts].some((face) => face.family === family && face.status === "loaded")))).toBe(true);
}

async function seedDraft(page: Page, bali = false) {
  await page.goto("/proposal.html?version=m");
  return page.evaluate(async (useBali) => {
    const path = "/src/proposal/l-model.ts";
    const { applyBaliPlan, initialOperationalProposal, operationsStorageKey } = await import(path);
    const starter = initialOperationalProposal();
    const draft = useBali ? applyBaliPlan(starter) : starter;
    if (!useBali) {
      for (const day of draft.days) {
        day.description = "";
        day.image = undefined;
      }
    }
    draft.operations.owner = "Anjali Nair";
    if (useBali) {
      const row = draft.days.flatMap((day: { services: { type: string; internalNote: string }[] }) => day.services).find((entry: { type: string }) => entry.type === "Flight");
      if (row) row.internalNote = "PRIVATE_OPERATION_NOTE";
    }
    localStorage.setItem(operationsStorageKey, JSON.stringify([draft]));
    return String(draft.id);
  }, bali);
}

for (const template of previews) {
  test(`${template.label} is a branded itinerary on mobile, desktop and A4`, async ({ page, request }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") errors.push(message.text());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(example(template.id));
    const customer = page.locator(`[data-customer-template="${template.id}"]`);
    await expect(customer.getByRole("heading", { level: 1 })).toHaveText(template.title);
    await expect(customer).toHaveAttribute("data-theme", "light");
    await expect(customer.getByRole("heading", { level: 1 })).toBeInViewport();
    await expect(customer.locator(".cx-cover-cta")).toBeInViewport();
    await expect(customer.getByRole("link", { name: "See your trip" })).toBeInViewport();
    await expect(customer.locator(".cx-cover").getByRole("button", { name: "Accept this trip" })).toHaveCount(0);
    await expect(customer.locator(".cx-header")).toHaveCount(0);
    expect(await customer.evaluate((node) => [document.documentElement.scrollWidth <= innerWidth, getComputedStyle(node).fontSize])).toEqual([true, "16px"]);
    await expect(customer.locator(".cx-cover .cx-logo img")).toHaveCSS("height", "72px");
    await expect(customer).toHaveCSS("font-family", /Satoshi/);
    await expect(customer.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /Clash Display/);
    if (template.id !== "journey-rajasthan") {
      await expect(customer.locator(".cx-price .cx-primary")).toHaveCSS("background-color", "rgb(1, 48, 193)");
    }
    await expect(customer.getByRole("region", { name: "Your trip price" })).toContainText(template.total);
    await expect(customer.locator(".cx-day")).toHaveCount(template.days);
    await expect(customer.locator(".cx-day").first().getByRole("img", { name: /Typical weather in/ })).toBeVisible();
    await expect(customer.locator(".cx-footer")).toContainText("Weather shown is typical for the month, not a forecast.");
    await expect(customer.getByRole("region", { name: "Your travel planner" }).getByRole("link", { name: "Chat on WhatsApp" }))
      .toHaveAttribute("href", /wa\.me\/919820014210\?text=Hi%20Anjali/);
    const undersizedTargets = await customer.locator("button:visible, a:visible, summary:visible").evaluateAll((targets) =>
      targets.flatMap((target) => {
        if (target.matches(".cx-skip, .cx-price-message a") || target.closest("[inert]")) return [];
        const { width, height } = target.getBoundingClientRect();
        return width >= 44 && height >= 44 ? [] : [`${target.getAttribute("aria-label") || target.textContent}: ${width}×${height}`];
      }));
    expect(undersizedTargets).toEqual([]);
    await fontsAndPhotos(page);
    const cover = customer.locator(".cx-cover img[fetchpriority=high]").first();
    const coverUrl = await cover.evaluate((image: HTMLImageElement) => image.currentSrc);
    expect(coverUrl).toMatch(/-640\.webp$/);
    const coverResponse = await request.get(coverUrl);
    expect(coverResponse.ok()).toBe(true);
    expect((await coverResponse.body()).length).toBeLessThanOrEqual(180_000);
    if (capture) await assertBrandFonts(page);
    expect(await customer.innerText()).not.toMatch(forbidden);
    if (capture) {
      await mkdir(capture, { recursive: true });
      await page.screenshot({ path: `${capture}/v1-${template.id}-390.png`, animations: "disabled" });
      await page.screenshot({ path: `${capture}/v1-${template.id}-390-full.png`, fullPage: true, animations: "disabled" });
    }
    await customer.locator("#itinerary").evaluate((section) => section.scrollIntoView({ block: "start" }));
    await expect(customer.getByRole("complementary", { name: "Trip decision" })).toBeInViewport();
    await expect(customer.getByRole("complementary", { name: "Trip decision" }).getByRole("link", { name: "Chat with Anjali on WhatsApp" })).toBeVisible();
    await expect(customer.getByRole("complementary", { name: "Trip decision" }).getByRole("button", { name: "Accept this trip" })).toBeVisible();
    await customer.locator("#trip-price").evaluate((section) => section.scrollIntoView({ block: "start" }));
    await expect(customer.getByRole("complementary", { name: "Trip decision" })).toHaveCount(0);
    await customer.locator("#your-planner").evaluate((section) => section.scrollIntoView({ block: "start" }));
    await expect(customer.getByRole("complementary", { name: "Trip decision" })).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await customer.locator(".cx-footer").evaluate((footer) =>
      footer.getBoundingClientRect().bottom <= (document.querySelector(".cx-actionbar")?.getBoundingClientRect().top ?? innerHeight))).toBe(true);
    const more = customer.locator(".cx-day").first().getByRole("button", { name: /^\d+ more photos?$/ });
    if (template.id === "journey-rajasthan") {
      await expect(more).toHaveCount(0);
      const photos = await customer.locator(".cx-cover img, .cx-day-lead img, .cx-day-strip img")
        .evaluateAll((images) => images.map((image) => image.getAttribute("src")));
      expect(new Set(photos).size).toBe(photos.length);
    } else {
      const moreLabel = await more.textContent();
      const extraCount = Number(moreLabel?.match(/^(\d+)/)?.[1]);
      await more.click();
      const less = customer.locator(".cx-day").first().getByRole("button", { name: "Show fewer photos" });
      await expect(less).toHaveAttribute("aria-expanded", "true");
      await expect(less).toBeFocused();
      await expect(customer.locator(".cx-day").first().locator(".cx-screen .cx-extra-grid button")).toHaveCount(extraCount);
      await expect(customer.locator(".cx-day").first().locator(".cx-screen .cx-extra-grid button").first()).toBeVisible();
      await less.click();
    }
    const strip = customer.getByRole("region", { name: "Photos from past guests" });
    if (template.id.startsWith("journey")) {
      await expect(strip.locator("ul").first().getByRole("button")).toHaveCount(6);
      const track = strip.locator(".cx-guests-track");
      const viewport = strip.locator(".cx-guests-viewport");
      await viewport.scrollIntoViewIfNeeded();
      await page.mouse.move(1, 1);
      await expect(track).toHaveCSS("animation-play-state", "running");
      await viewport.hover();
      await expect(track).toHaveCSS("animation-play-state", "paused");
      await page.mouse.move(1, 1);
      await strip.locator("ul").first().getByRole("button").first().focus();
      await expect(track).toHaveCSS("animation-play-state", "paused");
      await viewport.dispatchEvent("pointerdown", { pointerType: "touch" });
      await expect(viewport).toHaveAttribute("data-paused", "true");
      await viewport.dispatchEvent("pointerup", { pointerType: "touch" });
      await strip.getByRole("button", { name: "Pause photos" }).click();
      await expect(strip.getByRole("button", { name: "Play photos" })).toBeVisible();
      await expect(track).toHaveCSS("animation-play-state", "paused");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(track).toHaveCSS("animation-name", "none");
    } else await expect(strip).toHaveCount(0);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => scrollTo(0, 0));
    await expect(customer.locator(".cx-cover .cx-logo img")).toHaveCSS("height", "96px");
    await expect(customer.locator(".cx-header")).toBeHidden();
    if (capture) {
      await desktopCoverReady(page);
      await page.screenshot({ path: `${capture}/v1-${template.id}-1440.png`, animations: "disabled" });
      await page.screenshot({ path: `${capture}/v1-${template.id}-1440-full.png`, fullPage: true, animations: "disabled" });
    }
    const print = await preparePrint(page);
    await expect(print.locator(".cx-qr")).toHaveCount(1);
    const online = await print.locator(".cx-qr").getAttribute("data-qr");
    expect(online).toBe(`https://trips.flyhumaresaath.in/p/${template.id}`);
    await expect(print.locator(".cx-day:visible")).toHaveCount(template.days);
    await expect(print.locator(".cx-terms")).toContainText("Payment and cancellation");
    await expect(print.locator(".cx-cover .cx-logo img")).toHaveCSS("height", "96px");
    await expect(print.locator(".cx-print-logo .cx-logo img")).toHaveCSS("height", "56px");
    expect(await print.locator("details:not([open])").count()).toBe(0);
    expect(await print.locator(".cx-print-extras").evaluateAll((grids) =>
      grids.every((grid) => grid.querySelectorAll("img").length <= 6 && grid.querySelector("a[href*='#day-']")))).toBe(true);
    await expect(print.getByRole("button")).toHaveCount(0);
    await expect(print.locator(".cx-header:visible, .cx-actionbar:visible, video")).toHaveCount(0);
    expect(await print.innerText()).not.toMatch(forbidden);
    expect(errors).toEqual([]);
    if (capture) await savePrintedPdf(page, `${capture}/v1-${template.id}.pdf`, true);
  });

  test(`${template.label} keeps the saved draft and printed text public`, async ({ page }) => {
    const id = await seedDraft(page, true);
    await page.goto(`${customerRoute}&proposal=${id}&previewLayout=${template.id}`);
    const itinerary = page.locator("[data-customer-template]");
    await expect(itinerary).toContainText("BLR → DPS → BLR · Economy · Up to 1 stop · 20 kg checked baggage");
    expect(await itinerary.innerText()).not.toMatch(forbidden);
    const printed = await preparePrint(page);
    expect(await printed.innerText()).not.toMatch(forbidden);
    if (capture) await savePrintedPdf(page, `${capture}/privacy-${template.id}.pdf`);
  });

  test(`${template.label} passes colour contrast checks for all three brand cases`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(example(template.id));
    for (const kit of [undefined, { agencyName: "Atlas" }, { agencyName: "Sunshine", colours: { primary: "#FFD400" } }]) {
      if (kit) {
        await page.evaluate(({ key, kit }) => localStorage.setItem(key, JSON.stringify(kit)), { key: brandKey, kit });
        await page.reload();
      }
      await page.locator("[data-customer-template] h1").waitFor();
      const result = await new AxeBuilder({ page }).include("[data-customer-template]").withRules(["color-contrast"]).analyze();
      expect(result.violations).toEqual([]);
    }
  });
}

test("legacy example and draft links resolve to one of the four templates", async ({ page }) => {
  test.setTimeout(60_000);
  const aliases = [
    ["package", "trip-guide"], ["journal", "trip-guide"], ["daybook", "trip-guide"], ["brief", "trip-guide"],
    ["guide", "trip-guide"], ["route-story", "trip-guide"], ["traveller-reviews", "trip-guide"],
    ["postcard-album", "trip-guide"], ["travel-editorial", "trip-guide"], ["journey-atlas", "journey-rajasthan"],
    ["journey-atlas&trip=bali", "journey-bali"],
  ];
  for (const [alias, canonical] of aliases) {
    await page.goto(example(alias));
    await expect(page.locator("[data-customer-template]")).toHaveAttribute("data-customer-template", canonical, { timeout: 15_000 });
  }
});

test("staff can select a template with the keyboard and reopen the same proposal", async ({ page }) => {
  const id = await seedDraft(page);
  await page.goto(`/proposal.html?version=m&section=Preview&proposal=${id}`);
  const group = page.getByRole("radiogroup", { name: "Itinerary templates" });
  await expect(group.getByRole("radio")).toHaveCount(4);
  await expect(page.getByText("Example content: your itinerary will replace this")).toBeVisible();
  await expect(page.getByRole("link", { name: "Build itinerary" })).toHaveAttribute("href", /section=Itinerary/);
  await expect(group.locator("img")).toHaveCount(4);
  await expect(page.locator("[data-staff-document] .cx-pdf-controls")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save as PDF" })).toHaveCount(1);
  if (capture) await page.screenshot({ path: `${capture}/staff-picker-1440.png`, animations: "disabled" });
  const tripGuide = group.getByRole("radio", { name: /^Trip guide/ });
  await expect(tripGuide).toHaveAttribute("aria-checked", "true");
  await tripGuide.focus();
  await page.keyboard.press("ArrowDown");
  await expect(group.getByRole("radio", { name: /^Journey atlas · Rajasthan/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-customer-template]")).toHaveAttribute("data-customer-template", "journey-rajasthan");
  await expect(page.locator("[data-customer-template] h1")).toHaveText("Across Rajasthan, from forts to lakes");
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Open client preview" }).click();
  const client = await popup;
  await expect(client.locator("[data-customer-template]")).toContainText("Your planner is finalising the price", { timeout: 15_000 });
  await expect(client.locator("[data-customer-template]")).not.toContainText("Across Rajasthan, from forts to lakes");
  await client.close();
  await page.reload();
  await expect(group.getByRole("radio", { name: /^Journey atlas · Rajasthan/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Open client preview" })).toHaveClass(/pt-button--primary/);
  await expect(page.getByRole("link", { name: "See example" })).toHaveAttribute("href", /examplePreview=journey-rajasthan$/);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobilePicker = page.getByRole("button", { name: "Template: Journey atlas · Rajasthan" });
  const actions = await page.getByRole("button", { name: "More preview actions" }).boundingBox();
  const content = await page.getByRole("button", { name: "Cover", exact: true }).boundingBox();
  expect(content!.x + content!.width).toBeLessThanOrEqual(actions!.x);
  await mobilePicker.click();
  await expect(group).toBeVisible();
  expect(await group.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth;
  })).toBe(true);
  if (capture) await page.screenshot({ path: `${capture}/staff-picker-390.png`, animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(group).toHaveCount(0);
});

test("a fresh workspace opens the priced Bali itinerary in staff Preview", async ({ page }) => {
  await page.goto("/proposal.html?version=m&view=proposals");
  const bali = page.getByRole("row").filter({ hasText: "Bali Family Holiday" });
  await expect(bali).toContainText("₹3,06,604");
  await bali.click();
  await page.getByRole("tab", { name: "Preview" }).click();
  const canvas = page.locator(".v4-preview-canvas");
  await expect(canvas.locator(".cx-day")).toHaveCount(7);
  await expect(canvas.locator(".cx-price-total")).toHaveText("₹3,06,604");
  await expect(page.locator(".v4-preview-example")).toHaveCount(0);
  const toolbar = (await page.getByRole("toolbar", { name: "Preview tools" }).boundingBox())!;
  const panel = (await page.locator(".v4-preview-rail > :first-child").boundingBox())!;
  const canvasBox = (await canvas.boundingBox())!;
  const tabs = (await page.getByRole("tablist", { name: "Proposal sections" }).boundingBox())!;
  expect(canvasBox.y - (toolbar.y + toolbar.height)).toBeCloseTo(16, 1);
  expect(Math.abs(canvasBox.y - panel.y)).toBeLessThanOrEqual(1);
  expect(canvasBox.y - (tabs.y + tabs.height)).toBeLessThanOrEqual(56);
  const [customer] = await Promise.all([
    page.context().waitForEvent("page"),
    page.getByRole("button", { name: "Open client preview" }).click(),
  ]);
  const price = customer.locator("#trip-price");
  await expect(price).toContainText("Taxes (GST 5%)");
  await expect(price).toContainText("₹14,600");
  const saved = () => customer.evaluate(() => localStorage.getItem("parya.proposals.l.v1"));
  const before = await saved();
  await price.getByRole("button", { name: "Accept this trip" }).click();
  const confirmation = customer.getByRole("dialog");
  await expect(confirmation).toContainText("Preview only. Your client accepts here.");
  await confirmation.getByRole("button", { name: "Accept this trip" }).click();
  await expect(price.getByRole("status")).toBeVisible();
  expect(await saved()).toBe(before);
  await customer.reload();
  await expect(price.getByRole("button", { name: "Accept this trip" })).toBeVisible();
  await customer.close();
});

test("V4 B opens the Bali sample and preserves the variant in preview and PDF links", async ({ page }) => {
  await page.goto("/proposal.html?version=n");
  await expect(page.getByRole("heading", { name: "Queries", exact: true })).toBeVisible();
  await page.goto("/proposal.html?version=n&view=proposals");
  const bali = page.getByRole("row").filter({ hasText: "Bali Family Holiday" });
  await expect(bali).toContainText("₹3,06,604");
  await bali.click();
  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.locator(".v4-preview-canvas .cx-day")).toHaveCount(7);
  await expect(page).toHaveURL((url) => url.searchParams.get("version") === "n");
  await expect(page.getByRole("link", { name: "Brand kit settings" })).toHaveAttribute("href", /version=n&module=settings/);

  const [customer] = await Promise.all([
    page.context().waitForEvent("page"),
    page.getByRole("button", { name: "Open client preview" }).click(),
  ]);
  await expect(customer).toHaveURL((url) => url.searchParams.get("version") === "n" && url.searchParams.has("customerPreview"));
  await expect(customer.getByRole("link", { name: "Back to proposal preview" })).toHaveAttribute("href", /version=n/);
  await expect(customer.locator("#trip-price")).toContainText("₹3,06,604");
  await customer.close();

  const [examplePage] = await Promise.all([
    page.context().waitForEvent("page"),
    page.getByRole("link", { name: "See example" }).click(),
  ]);
  await expect(examplePage).toHaveURL((url) => url.searchParams.get("version") === "n" && url.searchParams.has("examplePreview"));
  const printed = await preparePrint(examplePage);
  const qr = new URL((await printed.locator(".cx-qr").getAttribute("data-qr"))!);
  expect(qr.searchParams.get("version")).toBe("n");
  expect(qr.searchParams.get("tier")).toBe("comfort");
  await examplePage.goto("/t/example/trip-guide?version=n");
  await expect(examplePage).toHaveURL((url) => url.pathname === "/proposal.html" && url.searchParams.get("version") === "n");
  await expect(examplePage.locator("[data-customer-template]")).toHaveAttribute("data-customer-template", "trip-guide");
  await examplePage.close();
});

test("Lab opens the V4 B proposal workspace", async ({ page }) => {
  const studioUrl = process.env.PARYA_LAB_URL;
  test.skip(!studioUrl, "PARYA_LAB_URL points to the running Studio entrance.");
  await page.goto(new URL("/lab/t/itinerary-builder/v4-B", studioUrl).href);
  const frame = page.locator('iframe[title="Itinerary builder V4 · B"]');
  await expect(frame).toHaveAttribute("src", /\/itinerary\/proposal\.html\?version=n/);
  await expect(frame.contentFrame().getByRole("heading", { name: "Queries", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "B", exact: true })).toHaveAttribute("aria-current", "page");
});

test("Brand kit settings re-theme all four examples and validate contrast", async ({ page }) => {
  await page.goto("/proposal.html?version=m");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/module=settings&settingsView=brand/);
  await expect(page.getByRole("heading", { name: "Brand kit" })).toBeVisible();
  await page.getByLabel("Agency name").fill("Harbour journeys");
  await page.getByRole("button", { name: "Remove logo" }).click();
  await expect(page.getByRole("button", { name: "Save brand kit" })).toBeDisabled();
  await page.locator(".brand-settings__upload input[type=file]").first().setInputFiles(
    resolve(process.cwd(), "site/public/brand/fly-humare-saath-lockup.png"));
  await page.getByLabel("Primary colour").fill("#FFD400");
  await page.getByLabel("Secondary colour").fill("#6858E0");
  await page.getByLabel("Accent colour").fill("#FA725E");
  await page.getByLabel("Display font", { exact: true }).click();
  await page.getByRole("option", { name: "Public Sans" }).click();
  await page.getByLabel("Body font", { exact: true }).click();
  await page.getByRole("option", { name: "Public Sans" }).click();
  await expect(page.getByText(/Primary on white .* Preview button/)).toBeVisible();
  await page.getByRole("button", { name: "Save brand kit" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Brand kit saved" })).toBeVisible();
  for (const template of previews) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(example(template.id));
    const itinerary = page.locator("[data-customer-template]");
    await expect(itinerary).not.toHaveCSS("--cx-action", "#0130c1");
    await expect(itinerary.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /Public Sans/);
    await expect(itinerary.locator(".cx-cover .cx-logo img")).toHaveAttribute("alt", "Harbour journeys");
    await fontsAndPhotos(page);
    if (capture) await page.screenshot({ path: `${capture}/harbour-${template.id}-390.png`, animations: "disabled" });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(itinerary.locator(".cx-header")).toBeHidden();
    if (capture) {
      await desktopCoverReady(page);
      await page.screenshot({ path: `${capture}/harbour-${template.id}-1440.png`, animations: "disabled" });
    }
  }
});

test("Trip guide filters days and accepts the trip using the sticky decision", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(example("trip-guide"));
  const filters = page.getByRole("group", { name: "Filter itinerary days" });
  await filters.getByRole("button", { name: "Day 4", exact: true }).click();
  await expect(page.locator(".cx-day:visible")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Rice terraces and village kitchens" })).toBeVisible();
  const decision = page.getByRole("complementary", { name: "Trip decision" });
  await decision.getByRole("button", { name: "Accept this trip" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Accept this trip" }).click();
  await expect(decision.getByRole("status")).toHaveText("You've accepted this trip");
  const print = await preparePrint(page);
  await expect(print.locator(".cx-day:visible")).toHaveCount(6);
  await page.emulateMedia({ media: "screen" });
  await filters.getByRole("button", { name: "All days" }).click();
  await expect(page.locator(".cx-day:visible")).toHaveCount(6);
});

test("Bali day rail supports arrows, keyboard navigation and a remembered list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(example("journey-bali"));
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByText("2 / 6", { exact: true })).toBeVisible();
  await page.getByRole("region", { name: "Your days" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("3 / 6", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "See all days as a list" }).click();
  await expect(page.getByRole("button", { name: "Browse days as postcards" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Browse days as postcards" })).toBeVisible();
});

test("saved work contact follows the assignee and removes unavailable WhatsApp actions", async ({ page }) => {
  const id = await seedDraft(page);
  await page.goto(`/proposal.html?version=m&section=Preview&proposal=${id}`);
  await page.getByRole("region", { name: "Content", exact: true }).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("textbox", { name: "Planner work phone" }).fill("+1 202 555 0155");
  await page.getByRole("textbox", { name: "Planner work email" }).fill("anjali@paryatech.example");
  await page.getByRole("button", { name: "Save contact" }).click();
  const planner = page.getByRole("region", { name: "Your travel planner" });
  await expect(planner.getByRole("link", { name: "+1 202 555 0155" })).toHaveAttribute("href", "tel:+12025550155");
  await page.reload();
  await expect(planner.getByRole("link", { name: "anjali@paryatech.example" })).toHaveAttribute("href", /^mailto:anjali@paryatech\.example/);
  await page.getByRole("button", { name: "Assigned to Anjali Nair. Change assignee" }).click();
  await page.getByRole("menuitemradio", { name: /Rahul Menon/ }).click();
  await expect(planner.getByText("Rahul Menon")).toBeVisible();
  await expect(planner.getByRole("link", { name: "Chat on WhatsApp" })).toHaveCount(0);
});

test("offline HTML export uses the public Bali document", async ({ page }) => {
  const { id } = await freshBali(page);
  await page.goto(`/proposal.html?version=m&section=Preview&proposal=${id}`);
  await page.getByRole("button", { name: "More preview actions" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Download HTML copy" }).click(),
  ]);
  const html = await readFile((await download.path())!, "utf8");
  const content = await page.evaluate((source) =>
    new DOMParser().parseFromString(source, "text/html").querySelector("main")?.textContent, html);
  expect(content).toContain("BLR → DPS → BLR · Economy · Up to 1 stop · 20 kg checked baggage");
  expect(content).toContain("Here's exactly what you're paying for");
  expect(content).toContain("Total to pay");
  expect(content).not.toMatch(breakdownPrivate);
  expect(content).not.toMatch(privateData);
});

test("a frozen legacy offer migrates layouts and keeps only customer copy", async ({ page }) => {
  await seedDraft(page, true);
  const document = await page.evaluate(async () => {
    const modelPath = "/src/proposal/l-model.ts";
    const { customerDocument, loadOperations } = await import(modelPath);
    const publicCopy = customerDocument(loadOperations().records[0]);
    publicCopy.customerLayout = "route-story";
    publicCopy.days.flatMap(({ services }: { services: { type: string; description: string }[] }) => services)
      .find(({ type }: { type: string }) => type === "Flight").description =
        "Sample return flight quotation for BLR–DPS–BLR. Schedule and availability require supplier confirmation before travel. | Economy Flex | From: BLR | To: DPS";
    return publicCopy;
  });
  await page.route("**/api/proposal-l/fixture-offer", (route) => route.fulfill({
    json: { number: 1, expires: "2099-12-31T00:00:00Z", document, revoked: false, superseded: false },
  }));
  await page.goto("/proposal.html?version=l&share=fixture-offer");
  const customer = page.locator('[data-customer-template="trip-guide"]');
  await expect(customer).toContainText("BLR → DPS → BLR · Economy · Up to 1 stop · 20 kg checked baggage");
  await expect(customer.getByRole("button", { name: "Accept this trip", exact: true })).toHaveCount(1);
  expect(await customer.innerText()).not.toMatch(forbidden);
});

test("day video opens on tap with controls and is omitted from the PDF", async ({ page }) => {
  const id = await seedDraft(page, true);
  await page.evaluate(async () => {
    const modelPath = "/src/proposal/l-model.ts";
    const { loadOperations, operationsStorageKey } = await import(modelPath);
    const draft = loadOperations().records[0];
    const poster = "/proposal-media/bali.jpg";
    draft.days[0].media = [1, 2, 3].map((index) => ({
      kind: "photo", src: `${poster}?photo=${index}`, caption: `Day one view ${index}`,
    })).concat({ kind: "video", src: "/day-one-fixture.mp4", caption: "Day one video" });
    draft.days[0].media.at(-1).poster = poster;
    draft.days[0].media.at(-1).durationS = 42;
    localStorage.setItem(operationsStorageKey, JSON.stringify([draft]));
  });
  await page.route("**/day-one-fixture.mp4", (route) => route.fulfill({ status: 204 }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${customerRoute}&proposal=${id}&previewLayout=trip-guide`);
  const day = page.locator(".cx-day").first();
  await expect(page.locator("video")).toHaveCount(0);
  await day.getByRole("button", { name: /^\d+ more (video|photos and videos)$/ }).click();
  await day.getByRole("button", { name: "Play video, 0:42" }).click();
  const video = page.getByRole("dialog").locator("video");
  await expect(video).toBeVisible();
  expect(await video.evaluate((element) => [element.controls, element.paused, element.autoplay, element.muted]))
    .toEqual([true, true, false, true]);
  await page.keyboard.press("Escape");
  const print = await preparePrint(page);
  await expect(print.locator("video")).toHaveCount(0);
  await expect(print.locator("[data-kind='video']:visible")).toHaveCount(0);
});

const breakdownCapture = process.env.PARYA_CAPTURE_BREAKDOWN_COVER === "1"
  ? resolve(process.cwd(), "../../.shots/breakdown-cover") : undefined;
const breakdownPrivate = /\b(?:cost|supplier|vendor|markup|margin|net|cardLabel|internalNote|CP|MAP|AP)\b|Bali Private Transport|Bali Visa Desk|PRIVATE_OPERATION_NOTE/i;
const openBreakdown = "See full price breakdown";
const closeBreakdown = "Hide price breakdown";
const staffBali = "/proposal.html?version=m&section=Preview";

async function freshBali(page: Page) {
  await page.goto(staffBali);
  return page.evaluate(async () => {
    const modelFile = "/src/proposal/l-model.ts";
    const supplyFile = "/src/supply/index.ts";
    const rateFile = "/src/proposal/v4-rate-quotes.ts";
    const { loadOperations, customerDocument, quoteFor, operationsStorageKey } = await import(modelFile);
    const { seedSupply } = await import(supplyFile);
    const { activateV4Rates, reconcileV4Rates } = await import(rateFile);
    const supply = seedSupply();
    const record = loadOperations(supply).records[0];
    localStorage.setItem(operationsStorageKey, JSON.stringify([record]));
    const proposal = activateV4Rates(reconcileV4Rates(record, supply, record.updated), supply);
    const document = customerDocument(proposal);
    return { id: String(record.id), quote: quoteFor(proposal), breakdown: document.priceBreakdown };
  });
}

for (const scenario of [...previews, { id: "live-bali", label: "Live Bali" }]) {
  test(`${scenario.label} breakdown fits four widths and prints fully expanded`, async ({ page }) => {
    test.setTimeout(70_000);
    const live = scenario.id === "live-bali";
    const actual = live ? await freshBali(page) : undefined;
    const url = actual ? `${customerRoute}&proposal=${actual.id}&previewLayout=journey-bali` : example(scenario.id);
    for (const width of [360, 390, 414, 1440]) {
      await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(url + (width === 414 ? "#price-breakdown" : ""));
      const trigger = page.locator("#trip-price button[aria-controls='price-breakdown']");
      if (width === 414) await expect(trigger).toHaveAttribute("aria-expanded", "true");
      else {
        await expect(trigger).toHaveText(openBreakdown);
        await expect(trigger).toHaveAttribute("aria-expanded", "false");
        await trigger.focus();
        await page.keyboard.press("Enter");
        await expect(trigger).toBeFocused();
      }
      const region = page.locator("#price-breakdown");
      await expect(region).toBeVisible();
      await expect(region).toHaveCSS("animation-name", "none");
      await region.scrollIntoViewIfNeeded();
      await expect(page.getByRole("complementary", { name: "Trip decision" })).toHaveCount(0);
      expect(await region.evaluate((node) => [node.scrollWidth <= node.clientWidth, document.body.scrollWidth <= document.body.clientWidth])).toEqual([true, true]);
      expect(await region.innerText()).not.toMatch(breakdownPrivate);
      await expect(region.locator("table")).toHaveCount(1);
      if (width === 1440) await expect(region.locator("table")).toBeVisible();
      else await expect(region.locator("table")).toBeHidden();
      if (scenario.id.includes("rajasthan") || scenario.id === "heritage-atlas") {
        await expect(region.getByText("Each adult (2)", { exact: true }).filter({ visible: true })).toHaveCount(1);
        await expect(region.getByText("Plus TCS", { exact: false })).toHaveCount(0);
      }
      if (live) {
        await expect(page.locator("#trip-price .cx-price-tcs")).toContainText("6,132");
        await expect(region).toContainText("3,12,736");
      }
      if (breakdownCapture) {
        await mkdir(breakdownCapture, { recursive: true });
        if (width === 390 || width === 1440) {
          await fontsAndPhotos(page);
          await region.evaluate((element) => element.scrollIntoView({ block: "start" }));
          await page.screenshot({ path: `${breakdownCapture}/${scenario.id}-breakdown-${width}.png`, animations: "disabled" });
          await mkdir(resolve(process.cwd(), "../../.shots/price-breakdown"), { recursive: true });
          await region.screenshot({ path: resolve(process.cwd(), `../../.shots/price-breakdown/${scenario.id}-${width}.png`), animations: "disabled" });
        }
      }
      await region.getByRole("button", { name: closeBreakdown }).click();
      await expect(trigger).toBeFocused();
      await expect(region).toBeHidden();
    }
    const print = await preparePrint(page);
    await expect(print.locator("#price-breakdown")).toBeVisible();
    await expect(print.locator(".cx-breakdown-table")).toBeVisible();
    await expect(print.locator(".cx-breakdown-print-pointer")).toBeVisible();
    await expect(print.locator(".cx-whatsapp-print svg")).toHaveCSS("color", "rgb(37, 211, 102)");
    expect(await print.innerText()).not.toMatch(breakdownPrivate);
    if (breakdownCapture) {
      await savePrintedPdf(page, `${breakdownCapture}/${scenario.id}.pdf`);
      if (actual) {
        const { quote, breakdown } = actual;
        const { writeFile } = await import("node:fs/promises");
        await writeFile(`${breakdownCapture}/live-bali-prices.json`, JSON.stringify({ quote, breakdown }, null, 2));
      }
    }
  });
}

test("Cover edits preview, persist, reset and keep the photo order across templates", async ({ page }) => {
  test.setTimeout(45_000);
  const { id } = await freshBali(page);
  await page.goto(`${staffBali}&proposal=${id}&previewLayout=journey-rajasthan`);
  const cover = page.getByRole("region", { name: "Cover", exact: true });
  await expect(cover.getByLabel("Title", { exact: true })).toHaveValue("Bali Family Holiday");
  await expect(cover.getByText("Suggested from your itinerary.")).toBeVisible();
  await expect(cover.getByRole("button", { name: /Set focal point/ })).toHaveCount(3);
  await cover.getByLabel("Title", { exact: true }).fill("Our Bali family trip");
  await cover.getByLabel("Highlight words").fill("family");
  const preview = page.locator("[data-staff-document] .cx-cover");
  await expect(preview.locator("h1 span")).toHaveText("family");
  await cover.getByLabel("Highlight words").fill("shores");
  await expect(cover.getByText("Use words from the title.")).toBeVisible();
  await expect(preview.locator("h1 span")).toHaveCount(0);
  await cover.getByLabel("Short intro").fill("Sunrise over the rice terraces.");
  await expect(preview).toContainText("Sunrise over the rice terraces.");
  await cover.getByLabel("Place line").fill("Bali’s coast and hills");
  await expect(preview).toContainText("coast and hills");
  await cover.getByRole("button", { name: "Set focal point for photo 1" }).press("ArrowLeft");
  await expect(preview.locator(".cx-picture img").first()).toHaveCSS("object-position", "40% 50%");
  await page.getByRole("radio", { name: "Journey atlas · Bali" }).click();
  await expect(cover.getByText("2 more photos saved for other templates.")).toBeVisible();
  await expect(cover.getByLabel("Highlight words")).toHaveCount(0);
  await expect(preview.locator(".cx-picture img").first()).toHaveCSS("object-position", "40% 50%");
  await cover.getByRole("button", { name: "Choose from trip photos" }).click();
  await page.getByRole("dialog", { name: "Choose from trip photos" }).getByRole("button", { name: /Choose Day/ }).first().click();
  await expect(preview.locator(".cx-picture img").first()).toHaveCSS("object-position", "50% 50%");
  const path = resolve(process.cwd(), "site/public/proposal-media/coast.jpg");
  await cover.locator("input[type=file]").setInputFiles(path);
  await expect(cover.getByRole("button", { name: "Add photo" })).toBeDisabled();
  await cover.getByLabel("Photo description").fill("Bali coast at sunset");
  await cover.getByRole("button", { name: "Add photo" }).click();
  await expect(cover.getByRole("status")).toHaveText("Saved ✓");
  await expect(preview.locator("img[alt='Bali coast at sunset']")).toBeVisible();
  await page.reload();
  await expect(cover.getByLabel("Title", { exact: true })).toHaveValue("Our Bali family trip");
  await expect(preview.locator("img[alt='Bali coast at sunset']")).toBeVisible();
  await cover.getByRole("button", { name: "Reset to suggested" }).click();
  const reset = page.getByRole("dialog", { name: "Reset cover" });
  await expect(reset).toContainText("Replace your cover text and photos with suggestions?");
  await reset.getByRole("button", { name: "Reset cover" }).click();
  await expect(cover.getByLabel("Title", { exact: true })).toHaveValue("Bali Family Holiday");
  await expect(cover.getByText("Suggested from your itinerary.")).toBeVisible();
});

for (const template of previews) {
  test(`${template.label} Cover controls fit and WhatsApp keeps its brand colours`, async ({ page }) => {
    test.setTimeout(40_000);
    const { id } = await freshBali(page);
    const url = `${staffBali}&proposal=${id}&previewLayout=${template.id}`;
    await page.goto(url);
    const cover = page.getByRole("region", { name: "Cover", exact: true });
    await expect(page.locator(".v4-preview-rail").getByRole("region").nth(1)).toHaveAccessibleName("Cover");
    const templatePanel = await page.locator(".v4-preview-rail").boundingBox();
    const canvas = await page.locator(".v4-preview-canvas").boundingBox();
    expect(Math.abs(templatePanel!.y - canvas!.y)).toBeLessThanOrEqual(1);
    await expect(page.getByRole("toolbar", { name: "Preview tools" }).locator(".pt-button--primary")).toHaveCount(1);
    const staffWa = page.locator("[data-staff-document] .cx-planner .cx-whatsapp-button");
    await expect(staffWa).toHaveCSS("background-color", "rgb(37, 211, 102)");
    await expect(staffWa).toHaveCSS("color", "rgb(11, 20, 26)");
    if (breakdownCapture) {
      await mkdir(breakdownCapture, { recursive: true });
      await cover.getByLabel("Title", { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${breakdownCapture}/${template.id}-cover-1440.png`, animations: "disabled" });
    }
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme });
      await page.getByRole("button", { name: "Cover", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Edit cover" })).toBeVisible();
      await expect(page.locator(".v4-cover-live .cx-cover")).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await page.locator(".v4-cover-page").evaluate((node) => node.scrollWidth <= node.clientWidth && document.body.scrollWidth <= innerWidth)).toBe(true);
      if (breakdownCapture) {
        await mkdir(resolve(process.cwd(), "../../.shots/cover-editor"), { recursive: true });
        await page.screenshot({ path: `${breakdownCapture}/${template.id}-cover-390-${colorScheme}.png`, animations: "disabled" });
        if (colorScheme === "light") await page.locator(".v4-cover-page").screenshot({
          path: resolve(process.cwd(), `../../.shots/cover-editor/${template.id}-390.png`), animations: "disabled",
        });
      }
      await page.getByRole("button", { name: "Back to Preview" }).click();
      await expect(page.getByRole("button", { name: "Cover", exact: true })).toBeFocused();
    }

    await page.goto(example(template.id));
    const colours = { primary: "#FFD400", secondary: "#6858E0", accent: "#FA725E" };
    await page.evaluate(({ brandKey, colours }) => localStorage.setItem(brandKey, JSON.stringify({ agencyName: "Harbour journeys", colours })), { brandKey, colours });
    await page.reload();
    const whatsapp = page.getByRole("link", { name: "Chat on WhatsApp" });
    await expect(whatsapp).toHaveCSS("background-color", "rgb(37, 211, 102)");
    await expect(whatsapp).toHaveCSS("color", "rgb(11, 20, 26)");
    await expect(whatsapp.locator("svg")).toHaveCSS("color", "rgb(11, 20, 26)");
    await page.locator("#trip-price button[aria-controls]").click();
    await expect(page.locator("#price-breakdown")).toHaveCSS("opacity", "1");
    const result = await new AxeBuilder({ page }).include("[data-customer-template]").withRules(["color-contrast"]).analyze();
    expect(result.violations).toEqual([]);
    await whatsapp.hover();
    await expect(whatsapp).toHaveCSS("background-color", "rgb(31, 191, 91)");
  });
}

test("pending and fixed quotes expose the right price disclosure without partial totals", async ({ page }) => {
  const { id } = await freshBali(page);
  const route = customerRoute + "&proposal=" + id;
  const updateQuote = (fixed: boolean) => page.evaluate((isFixed) => {
    const key = "parya.proposals.l.v1";
    const rows = JSON.parse(localStorage.getItem(key)!);
    const proposal = rows[0];
    if (isFixed) {
      proposal.quotedPrice = 300000;
      delete proposal.pricing;
    } else {
      const flight = proposal.days.flatMap((day: { services: { id: string; type: string }[] }) => day.services)
        .find((service: { type: string }) => service.type === "Flight");
      proposal.l.selections[flight.id].manual.confirmed = false;
    }
    localStorage.setItem(key, JSON.stringify(rows));
  }, fixed);
  await updateQuote(false);
  await page.goto(route);
  await page.getByRole("button", { name: "What we're still confirming" }).click();
  const section = page.locator("#price-breakdown");
  await expect(section).toContainText("Bengaluru");
  expect(await section.innerText()).not.toMatch(/₹|\d{1,3}(,\d{2,3})+/);
  await updateQuote(true);
  await page.reload();
  await page.getByRole("button", { name: "See full price breakdown" }).click();
  await expect(section).toContainText("for a line-by-line breakdown");
  await expect(section.getByRole("heading", { name: "Taxes" })).toBeVisible();
  await expect(section.locator(".cx-breakdown-people, .cx-breakdown-parts")).toHaveCount(0);
});
