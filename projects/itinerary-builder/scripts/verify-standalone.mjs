// Checks the standalone customer pages (npm run build:standalone) the way a recipient opens them: from file://,
// with every request except file: and data: blocked.
// Usage: npm run verify:standalone [-- --shots <dir>]   (screenshots at 1440 and 390 when --shots is given)
import { existsSync, readdirSync, statSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const project = join(dirname(fileURLToPath(import.meta.url)), "..");
const outRoot = join(project, "dist-standalone");
const shotsArg = process.argv.indexOf("--shots");
const shots = shotsArg > 0 ? resolve(process.argv[shotsArg + 1]) : undefined;
const files = existsSync(outRoot) ? readdirSync(outRoot).filter((name) => name.endsWith(".html")).sort() : [];
if (!files.length) throw new Error("No pages in dist-standalone/. Run npm run build:standalone first.");
if (shots) await mkdir(shots, { recursive: true });

const browser = await chromium.launch();
let failures = 0;

async function open(file, width, height = 900) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const problems = [];
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("file:") || url.startsWith("data:")) return route.continue();
    problems.push(`blocked request ${url}`);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("requestfailed", (request) => { if (!request.url().startsWith("data:")) problems.push(`failed request ${request.url()}`); });
  page.on("console", (message) => { if (message.type() === "error") problems.push(`console error: ${message.text()}`); });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  await page.goto(pathToFileURL(join(outRoot, file)).href, { waitUntil: "load" });
  await page.locator("article.cx-itinerary").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { context, page, problems };
}

/** Scrolls through the page so lazy photos load, then back to the top. */
async function scrollThrough(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
      scrollTo(0, y);
      await new Promise((done) => setTimeout(done, 40));
    }
    scrollTo(0, 0);
  });
  await page.waitForTimeout(300);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const total = (page) => page.locator("data.cx-price-total").first().innerText();

for (const file of files) {
  const results = [];
  const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); if (!ok) failures++; };
  const name = file.replace(/\.html$/, "");
  const size = statSync(join(outRoot, file)).size;

  // Desktop: render, interactions.
  const desktop = await open(file, 1440);
  const { page } = desktop;
  await scrollThrough(page);
  check("staff toolbar absent", await page.locator(".staff-preview-canvas, .v4-staff-toolbar, [data-staff-toolbar]").count() === 0);
  check("bundled photos all found", (await page.evaluate(() => window.__standaloneMissing ?? ["(rewriter missing)"])).length === 0,
    String(await page.evaluate(() => window.__standaloneMissing)));
  check("photos decoded", await page.evaluate(() => [...document.images].every((image) => !image.complete || image.naturalWidth > 0)));
  if (shots) await page.screenshot({ path: join(shots, `${name}-1440.png`), fullPage: true });

  const before = await total(page);
  const premium = page.locator('.cx-option-list input[type="radio"][value="premium"]').first();
  await premium.check({ force: true });
  await page.waitForTimeout(200);
  const after = await total(page);
  check("option switch changes the trip total", before !== after && await premium.isChecked(), `${before} → ${after}`);
  await page.locator('.cx-option-list input[type="radio"][value="comfort"]').first().check({ force: true });

  const breakdown = page.getByRole("button", { name: "See full price breakdown" }).first();
  await breakdown.click();
  check("price breakdown expands", await page.getByRole("button", { name: "Hide price breakdown" }).first().isVisible());

  const terms = page.locator("summary", { hasText: "Cancellation and terms" }).first();
  const wasOpen = await terms.evaluate((summary) => summary.parentElement.open);
  await terms.click();
  const toggled = await terms.evaluate((summary) => summary.parentElement.open);
  await terms.click();
  check("terms accordion toggles", toggled !== wasOpen && await terms.evaluate((summary) => summary.parentElement.open) === wasOpen,
    `${wasOpen ? "open" : "closed"} → ${toggled ? "open" : "closed"} → back`);

  await page.getByRole("button", { name: /^See photo:/ }).first().click();
  const viewer = page.getByRole("dialog").first();
  await viewer.waitFor({ timeout: 3000 }).catch(() => undefined);
  check("photo viewer opens", await viewer.isVisible());
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "hidden", timeout: 3000 }).catch(() => undefined);

  const whatsapp = await page.locator('a[href^="https://wa.me/"]').first().getAttribute("href");
  check("WhatsApp is a wa.me link", Boolean(whatsapp));

  await page.getByRole("button", { name: /^Accept / }).first().click();
  const dialog = page.locator(".cx-accept-dialog");
  await dialog.waitFor({ timeout: 3000 }).catch(() => undefined);
  check("accept dialog opens", await dialog.isVisible());
  const field = dialog.getByLabel("Your name");
  if (await field.count()) await field.fill("Asha Rao");
  await dialog.locator('button[type="submit"]').click();
  const toast = page.locator(".pt-toast__title", { hasText: "Preview complete" }).first();
  await toast.waitFor({ timeout: 3000 }).catch(() => undefined);
  check("accept confirms in preview (toast, no network)", await toast.isVisible());

  // Print: Save as PDF opens the print dialog with the F print CSS (stubbed here so the run does not block).
  await page.evaluate(() => {
    window.__printed = 0;
    const stub = (target) => { target.print = () => { window.__printed++; }; };
    stub(window);
    new MutationObserver(() => document.querySelectorAll("iframe.customer-itinerary-print-frame").forEach((frame) => frame.contentWindow && stub(frame.contentWindow)))
      .observe(document.body, { childList: true });
  });
  await page.getByRole("button", { name: /Save as PDF|Download PDF/ }).first().click();
  await page.waitForFunction(() => window.__printed > 0, undefined, { timeout: 8000 }).catch(() => undefined);
  check("Save as PDF prints", await page.evaluate(() => window.__printed > 0));
  check("desktop: no failed requests or console errors", desktop.problems.length === 0, desktop.problems.join("; "));
  await desktop.context.close();

  // Widths: no horizontal overflow; phone compare switch.
  for (const width of [1440, 768, 390]) {
    const view = await open(file, width, width === 390 ? 844 : 900);
    await scrollThrough(view.page);
    const extra = await overflow(view.page);
    check(`no horizontal overflow at ${width}`, extra <= 0, `${extra}px`);
    if (width === 390) {
      if (shots) await view.page.screenshot({ path: join(shots, `${name}-390.png`), fullPage: true });
      const switcher = view.page.locator(".cx-d-col-switch").first();
      if (await switcher.count()) {
        await switcher.scrollIntoViewIfNeeded();
        const scroller = view.page.locator(".cx-d-col-scroll").first();
        const start = await scroller.evaluate((element) => element.scrollLeft);
        await switcher.getByText("Premium", { exact: true }).click();
        await view.page.waitForTimeout(700);
        const end = await scroller.evaluate((element) => element.scrollLeft);
        check("phone compare switch shows the other option", end > start, `${start} → ${end}`);
      } else check("phone compare switch present", false);
    }
    check(`${width}: no failed requests or console errors`, view.problems.length === 0, view.problems.join("; "));
    await view.context.close();
  }

  console.log(`\n${file} (${(size / 1024 / 1024).toFixed(1)} MB)`);
  for (const { name: label, ok, detail } of results) console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
}
await browser.close();
if (failures) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll standalone checks passed.");
