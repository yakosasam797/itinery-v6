import { expect, test, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { CustomerProposalDocument } from "../site/src/proposal/l-types";

const layouts = ["trip-guide", "heritage-atlas", "journey-rajasthan", "journey-bali"] as const;
const preview = "/proposal.html?version=n&customerPreview=1";
const capture = process.env.PARYA_CAPTURE_V4B === "1" ? resolve(process.cwd(), "../../.shots/v4b/customer") : undefined;
const privateCopy = /\b(?:supplier|vendor|markup|margin|net|cost|tierGroup|CP|MAP|HB|FB)\b|Valley Family Hospitality|Bali Private Transport|Bali Family Stays|Ubud Nature Hospitality|PRIVATE_OPERATION_NOTE/i;

async function liveBali(page: Page, planner?: string) {
  await page.goto("/proposal.html?version=n&section=Overview");
  return page.evaluate(async (planner) => {
    const modelFile = "/src/proposal/l-model.ts";
    const supplyFile = "/src/supply/index.ts";
    const rateFile = "/src/proposal/v4-rate-quotes.ts";
    const { loadOperations, operationsStorageKey, customerDocument } = await import(modelFile);
    const { seedSupply } = await import(supplyFile);
    const { activateV4Rates, reconcileV4Rates } = await import(rateFile);
    const supply = seedSupply();
    const record = loadOperations(supply).records[0];
    record.operations.ratesReviewed = true;
    if (planner) record.operations.owner = planner;
    localStorage.setItem(operationsStorageKey, JSON.stringify([record]));
    const proposal = activateV4Rates(reconcileV4Rates(record, supply, record.updated), supply);
    return { id: record.id as string, document: customerDocument(proposal, "journey-bali") as CustomerProposalDocument };
  }, planner);
}

async function selectOption(page: Page, option: string, position = 0) {
  const radio = page.getByRole("radiogroup", { name: "Choose your option" }).nth(position).getByRole("radio", { name: new RegExp(option) });
  await radio.locator("..").click();
  for (const group of await page.getByRole("radiogroup", { name: "Choose your option" }).all())
    await expect(group.getByRole("radio", { name: new RegExp(option) })).toBeChecked();
}

async function fontsAndPhotos(page: Page) {
  await page.locator(".cx-itinerary").waitFor();
  await page.locator(".cx-itinerary img").evaluateAll(async (images) => {
    await document.fonts.ready;
    await Promise.allSettled(images.map((image) => {
      const photo = image as HTMLImageElement;
      photo.loading = "eager";
      return photo.decode();
    }));
  });
}

async function printCustomer(page: Page, filename: string) {
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const frame = document.querySelector<HTMLIFrameElement>(".customer-itinerary-print-frame");
      if (!frame?.contentWindow) return;
      observer.disconnect();
      frame.contentWindow.print = () => { frame.dataset.printRequested = "true"; };
    });
    observer.observe(document.body, { childList: true });
  });
  await page.locator(".cx-cover").evaluate((cover) => window.scrollTo(0, Math.ceil(cover.getBoundingClientRect().bottom + scrollY) + 8));
  const controls = page.viewportSize()!.width >= 1024 ? ".cx-header" : ".cx-footer-pdf";
  await page.locator(controls).getByRole("button", { name: "Save as PDF", exact: true }).click();
  const frame = page.locator(".customer-itinerary-print-frame");
  await expect(frame).toHaveAttribute("data-print-requested", "true");
  await page.emulateMedia({ media: "print" });
  const document = frame.contentFrame().locator(".cx-itinerary");
  await expect(document.locator(".cx-b-print-option")).toContainText("Option: Premium");
  await expect(document.locator("#print-options")).toHaveCount(1);
  for (const id of ["stays", "transport", "price-breakdown", "payments"])
    await expect(document.locator(`#${id}`)).toBeVisible();
  await expect(document.locator(".cx-b-payment-card:visible")).toHaveCount(2);
  await expect(document.locator("[data-cta='accept']:visible")).toHaveCount(0);
  expect(await document.innerText()).not.toMatch(privateCopy);
  await expect(page).toHaveTitle(/-Premium$/);
  if (capture) {
    const html = await frame.evaluate((element: HTMLIFrameElement) => "<!doctype html>" + element.contentDocument!.documentElement.outerHTML);
    const print = await page.context().newPage();
    try {
      await print.emulateMedia({ media: "print" });
      const uri = new URL("v4b-print-check.html", page.url()).href;
      await print.route(uri, (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
      await print.goto(uri);
      await fontsAndPhotos(print);
      await print.pdf({ path: `${capture}/${filename}-Premium.pdf`, format: "A4", printBackground: true, preferCSSPageSize: true });
    } finally { await print.close(); }
  }
}

for (const layout of [...layouts, "live-bali"] as const) {
  test(`${layout} switches both options, fits four widths, and prints the selected option`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    const live = layout === "live-bali" ? await liveBali(page) : undefined;
    const route = live ? `${preview}&proposal=${live.id}&previewLayout=journey-bali` : `${preview}&examplePreview=${layout}`;
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route);
    const root = page.locator(".cx-itinerary");
    const price = root.locator("#trip-price");
    const stays = root.locator("#stays");
    const transport = root.locator("#transport");
    const payments = root.locator("#payments");
    await expect(root.getByRole("heading", { name: "Ready to go?" })).toHaveCount(1);
    await expect(price.getByRole("button", { name: /Accept/ })).toHaveCount(0);
    const before = await Promise.all([price.locator(".cx-price-total"), stays, payments].map((region) => region.innerText()));
    const previousTransport = await transport.innerText();
    await selectOption(page, "Premium", 1);
    await expect(page).toHaveURL(/tier=/);
    await expect(root.getByRole("status").filter({ hasText: "Showing Premium" })).toBeAttached();
    for (const [index, region] of [price.locator(".cx-price-total"), stays, payments].entries())
      expect(await region.innerText()).not.toEqual(before[index]);
    if (!live) expect(await transport.innerText()).not.toEqual(previousTransport);
    await page.reload();
    await expect(root.getByRole("radiogroup", { name: "Choose your option" })).toHaveCount(2);
    for (const group of await root.getByRole("radiogroup", { name: "Choose your option" }).all())
      await expect(group.getByRole("radio", { name: /Premium/ })).toBeChecked();
    await expect(root.locator("#ready [data-cta=accept]")).toHaveText("Accept Premium");
    await expect(root.locator("#ready .cx-whatsapp-button")).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
    if (!live) {
      await root.locator("#ready").getByRole("button", { name: "Accept Premium" }).click();
      const dialog = page.getByRole("dialog", { name: "Accept Premium for everyone?" });
      await expect(dialog.getByText("Preview only. Your client accepts here.")).toBeVisible();
      await dialog.getByRole("button", { name: "Accept Premium" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(root.locator("#ready [data-cta=accept]")).toHaveText("Accept Premium");
    }
    const tonight = root.locator(".cx-b-tonight a").first();
    const firstStay = await tonight.getAttribute("href");
    expect(firstStay).toMatch(/^#stay-/);
    await tonight.click();
    await expect(root.locator(firstStay!)).toBeFocused();
    if (live) {
      await expect(stays).toContainText("Premium Pool View");
      await expect(stays).toContainText("Ubud Valley View Retreat");
      await expect(transport.locator(".cx-b-move")).toHaveCount(8);
      const tier = live.document.tiers!.find(({ name }) => name === "Premium")!;
      await expect(price.locator(".cx-price-total")).toContainText(tier.quote.total.toLocaleString("en-IN"));
      await expect(payments).toContainText(tier.payments.payers[0].steps[0].pays.toLocaleString("en-IN"));
      await expect(root.locator("#day-7 .cx-b-tonight")).toHaveCount(0);
    }
    for (const width of [360, 390, 414, 1440]) {
      await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
      await price.getByRole("button", { name: "See full price breakdown" }).click();
      const breakdown = root.locator("#price-breakdown");
      await expect(breakdown).toContainText("Each family's share", { ignoreCase: true });
      await expect(root.locator(".cx-whatsapp-button:visible").first()).toHaveCSS("background-color", "rgb(37, 211, 102)");
      await expect(root.locator(".cx-whatsapp-button:visible").first()).toHaveCSS("color", "rgb(11, 20, 26)");
      expect(await root.evaluate((element) => [document.documentElement, element,
        ...element.querySelectorAll("#stays,#transport,#trip-price,#price-breakdown,#payments,#ready")]
        .filter((region) => region.scrollWidth > region.clientWidth + 1).map((region) => region.id || region.className))).toEqual([]);
      expect(await root.innerText()).not.toMatch(privateCopy);
      if (width === 390 || width === 1440) {
        const steps = await page.evaluate(() => Math.ceil((document.documentElement.scrollHeight - innerHeight) / (innerHeight * .8)));
        for (let index = 0; index <= steps; index++) {
          const counts = await page.evaluate(async (index) => {
            window.scrollTo(0, innerHeight * .8 * index);
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            const inside = (node: Element) => {
              const bounds = node.getBoundingClientRect();
              return getComputedStyle(node).visibility === "visible" && bounds.bottom > 0 && bounds.top < innerHeight;
            };
            const pastCover = document.querySelector(".cx-cover")!.getBoundingClientRect().bottom <= 0;
            return { accept: [...document.querySelectorAll("[data-cta=accept]")].filter(inside).length,
              chat: [...document.querySelectorAll(".cx-whatsapp-button")].filter(inside).length,
              pastCover };
          }, index);
          expect(counts.accept, `Accept at ${width}px, step ${index}`).toBe(counts.pastCover ? 1 : 0);
          expect(counts.chat, `WhatsApp at ${width}px, step ${index}`).toBeLessThanOrEqual(1);
        }
      }
      if (capture) {
        await mkdir(capture, { recursive: true });
        await fontsAndPhotos(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        await root.screenshot({ path: `${capture}/${layout}-${width}.png`, animations: "disabled" });
      }
      await breakdown.getByRole("button", { name: "Hide price breakdown" }).click();
    }
    await selectOption(page, "Comfort");
    expect(await root.innerText()).not.toMatch(privateCopy);
    await selectOption(page, "Premium");
    await printCustomer(page, layout);
    expect(errors).toEqual([]);
  });
}

test("staff preview shows both decision actions and confirms without accepting the trip", async ({ page }) => {
  const { id } = await liveBali(page, "Vimal Joseph");
  await page.goto(`/proposal.html?version=n&section=Preview&proposal=${id}&previewLayout=journey-bali`);
  const staff = page.locator("[data-staff-document] .cx-itinerary");
  const ready = staff.getByRole("region", { name: "Ready to go?" });
  const bar = staff.getByRole("complementary", { name: "Trip decision" });
  const accept = ready.getByRole("button", { name: "Accept Comfort" });
  const chat = ready.getByRole("link", { name: "Chat on WhatsApp" });
  await expect(ready).toContainText("Vimal will hold your rooms");
  await expect(chat).toHaveAttribute("href", /^https:\/\/wa\.me\/919820014210\?text=/);
  await expect(accept).toBeVisible();

  for (const [width, height] of [[1440, 1000], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await staff.locator("#itinerary").evaluate((section) => section.scrollIntoView({ block: "start" }));
    await expect(bar.getByRole("button", { name: "Accept Comfort" })).toBeInViewport();
    await expect(bar.getByRole("link", { name: /on WhatsApp/ })).toBeInViewport();
    await ready.evaluate((section) => section.scrollIntoView({ block: "center" }));
    await expect(accept).toBeInViewport();
    await expect(chat).toBeInViewport();
    await expect(bar).toHaveCount(0);
  }

  await accept.click();
  const dialog = page.getByRole("dialog", { name: "Accept Comfort for everyone?" });
  await expect(dialog.getByText("Preview only. Your client accepts here.")).toBeVisible();
  const name = dialog.getByRole("textbox", { name: "Your name" });
  await expect(name).toBeFocused();
  await expect(name).toHaveCSS("outline-style", "none");
  await dialog.getByRole("button", { name: "Accept Comfort" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Preview complete", { exact: true })).toBeVisible();
  await expect(accept).toBeVisible();
  await page.reload();
  await expect(accept).toBeVisible();
});

test("staff edit, publish and share Bali before the customer accepts an option for both families", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/proposal.html?version=n");
  const id = await page.evaluate(async () => {
    const modelFile = "/src/proposal/l-model.ts";
    const supplyFile = "/src/supply/index.ts";
    const { loadOperations, operationsStorageKey } = await import(modelFile);
    const { seedSupply } = await import(supplyFile);
    const proposal = { ...loadOperations(seedSupply()).records[0], id: crypto.randomUUID() };
    localStorage.setItem(operationsStorageKey, JSON.stringify([proposal]));
    return proposal.id as string;
  });
  await page.goto(`/proposal.html?version=n&proposal=${id}&section=Overview&previewLayout=journey-bali`);
  await page.getByRole("button", { name: "Edit trip requirements" }).click();
  const form = page.getByRole("form", { name: "Trip requirements" });
  await form.getByRole("region", { name: "Sharma family", exact: true }).getByLabel("Family name").fill("Sharma family holiday");
  await form.getByRole("button", { name: "Add family", exact: true }).click();
  await form.getByRole("region", { name: "Family 3", exact: true }).getByLabel("Family name").fill("Additional family");
  await form.getByRole("button", { name: "Additional family actions" }).click();
  await page.getByRole("menuitem", { name: "Delete family" }).click();
  await form.getByRole("button", { name: "Add option", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add option" });
  await add.getByLabel("Name", { exact: true }).fill("Flexible");
  await add.getByRole("button", { name: "Add option", exact: true }).click();
  await form.getByRole("button", { name: "Flexible actions" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete option" }).click();
  await form.getByRole("button", { name: "Save trip details" }).click();
  await expect(page.getByText("Sharma family holiday", { exact: true }).first()).toBeVisible();

  await page.getByRole("tab", { name: /^Itinerary/ }).click();
  await page.getByRole("radio", { name: /^Stays/ }).click();
  await expect(page.getByRole("button", { name: "Edit Ubud Nature Retreat" })).toBeVisible();
  await page.getByRole("radiogroup", { name: "Option", exact: true }).getByRole("radio", { name: /^Premium/ }).click();
  await expect(page.getByRole("button", { name: "Edit Ubud Valley View Retreat" })).toBeVisible();
  await page.getByRole("tab", { name: "Costing" }).click();
  const schedule = page.getByRole("region", { name: "Payment schedule · Premium" });
  await schedule.getByLabel("Label · Step 1").fill("Booking deposit");
  await schedule.getByRole("button", { name: "Save schedule" }).click();
  await expect(schedule.getByText("Edited schedule", { exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "I reviewed the saved rates, dates, party and terms" }).check();
  await page.getByRole("button", { name: "Save pricing & terms" }).click();
  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.locator(".v4-preview-canvas #payments")).toContainText("Booking deposit");

  await page.getByRole("tab", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Create customer version" }).click();
  const publish = page.getByRole("dialog").getByRole("button", { name: "Publish customer link" });
  await publish.click();
  const publishedLink = page.getByRole("link", { name: "Open published customer link" });
  await expect(publishedLink).toBeVisible();
  const url = (await publishedLink.getAttribute("href"))!;
  const token = new URL(url).searchParams.get("share") ?? new URL(url).pathname.split("/").at(-1)!;
  const api = new URL(`/api/proposal-l/${token}`, url).href;
  const offer = await (await page.request.get(api)).json();
  const document = offer.document as CustomerProposalDocument;
  const premium = document.tiers!.find(({ name }) => name === "Premium")!;
  const comfort = document.tiers!.find(({ name }) => name === "Comfort")!;
  expect(document.tiers!.map(({ name }) => name)).toEqual(["Comfort", "Premium"]);
  expect(JSON.stringify(document)).not.toMatch(privateCopy);

  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Preview" }).click();
  await page.getByRole("combobox", { name: "Viewing as" }).click();
  await page.getByRole("option", { name: premium.payments.payers[1].name, exact: true }).click();
  await page.getByRole("button", { name: `Copy link for ${premium.payments.payers[1].name}` }).click();
  const familyLink = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(familyLink).searchParams.get("family")).toBe(premium.payments.payers[1].familyId);
  const customer = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const trip = await customer.newPage();
    expect(new URL(url).searchParams.get("version")).toBe("n");
    await trip.goto(familyLink);
    await expect(trip.getByRole("radiogroup", { name: "Payment family" }).getByRole("radio", { name: premium.payments.payers[1].name })).toBeChecked();
    await trip.goto(new URL(`/t/${token}?family=${premium.payments.payers[1].familyId}`, url).href);
    await expect(trip).toHaveURL(/version=n.*family=/);
    await expect(trip.getByRole("radiogroup", { name: "Payment family" }).getByRole("radio", { name: premium.payments.payers[1].name })).toBeChecked();
    await expect(trip.getByRole("button", { name: /^Preview content:/ })).toHaveCount(0);
    await expect(trip.getByRole("radiogroup", { name: "Preview device" })).toHaveCount(0);
    await selectOption(trip, "Premium");
    await trip.locator("#ready").getByRole("button", { name: "Accept Premium" }).click();
    const dialog = trip.getByRole("dialog", { name: "Accept Premium for everyone?" });
    await expect(dialog.getByLabel("Your name")).toHaveValue(document.leadName!);
    await expect(dialog.getByText(/Accepting for both families/i)).toBeVisible();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Accept Premium" }).click();
    await expect(trip.getByRole("heading", { name: "You're all set" })).toBeVisible();
    const accepted = await (await customer.request.get(api)).json();
    expect(accepted.response).toMatchObject({ tierId: premium.id, acceptedBy: document.leadName });
    const saved = (accepted.document as CustomerProposalDocument).tiers!.find(({ id }) => id === premium.id)!;
    expect(saved.payments.acceptedAt).toBe(accepted.response.at);
    expect(saved.payments.payers).toHaveLength(2);
    for (const option of [comfort, saved]) {
      const payers = option.payments.payers;
      expect(payers.reduce((total, payer) => total + payer.total, 0)).toBe(option.quote.total);
      expect(payers.reduce((total, payer) => total + payer.tcs, 0)).toBe(option.priceBreakdown.tcs?.amount);
      for (const payer of payers) {
        expect(payer.steps.reduce((total, step) => total + step.pays, 0)).toBe(payer.pays);
        expect(payer.steps.reduce((total, step) => total + step.tcs, 0)).toBe(payer.tcs);
      }
    }
    expect(saved.payments.payers.every((payer) => payer.steps.every((step) => step.dueDate))).toBe(true);
    if (capture) await writeFile(`${capture}/bali-reconciliation.json`, JSON.stringify({ comfort, premium: saved, accepted: accepted.response }, null, 2));
    const repeat = await customer.request.post(`${api}/response`, { data: { status: "Accepted", tierId: comfort.id } });
    expect(repeat.status()).toBe(409);
    const staff = await (await page.request.get(new URL(`/api/proposal-l/responses?proposal=${accepted.document.id}`, url).href)).json();
    expect(Object.values(staff)).toContainEqual(accepted.response);
    await trip.goto(`${url}&tier=${comfort.id}`);
    await expect(trip.getByRole("radiogroup", { name: "You accepted Premium" })).toHaveCount(2);
    for (const switcher of await trip.getByRole("radiogroup", { name: "You accepted Premium" }).all()) {
      await expect(switcher.getByRole("radio", { name: /Premium/ })).toBeChecked();
      await expect(switcher.getByRole("radio", { name: /Comfort/ })).toBeDisabled();
    }
  } finally { await customer.close(); }
});

test("one family and one option keep the B sections without option or family controls", async ({ page }) => {
  const { document } = await liveBali(page);
  const { tiers: _tiers, families: _families, billing: _billing, leadName: _lead, ...legacy } = document;
  delete legacy.priceBreakdown?.families;
  delete legacy.priceBreakdown?.familyShares;
  await page.route("**/api/proposal-l/legacy-b", (route) => route.fulfill({
    json: { number: 1, expires: "2099-12-31T00:00:00Z", document: { ...legacy, customerLayout: "journey-bali" } },
  }));
  await page.goto("/proposal.html?version=n&share=legacy-b");
  const root = page.locator(".cx-itinerary");
  await expect(root.locator("#ready [data-cta=accept]")).toHaveText("Accept this trip");
  await expect(root.getByRole("radiogroup")).toHaveCount(0);
  await expect(root.locator("#print-options")).toHaveCount(0);
  await expect(root.locator(".cx-b-family-totals")).toHaveCount(0);
  const sections = await root.locator("#itinerary,#stays,#transport,#trip-price,#price-breakdown,#payments,.cx-b-terms,#ready")
    .evaluateAll((nodes) => nodes.map((node) => node.id || node.classList[0]));
  expect(sections).toEqual(["itinerary", "stays", "transport", "trip-price", "price-breakdown", "payments", "cx-b-terms", "ready"]);
});
