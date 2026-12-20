// POST /itinerary/api/pdf: the V4 · F customer PDF, rendered by Cloudflare Browser Rendering (env.BROWSER).
// Same contract as the local renderer (projects/itinerary-builder/site/pdf/contract.js): the browser sends the
// customer document it shows, this opens the itinerary render route on this Worker's own origin with the input
// injected, waits for html[data-pdf-ready] and returns page.pdf. Without the `browser` binding it answers
// 501 { error: "pdf-unavailable" } and the page falls back to the print dialog. Enabling it: docs/publishing.md
// § Customer PDFs. The document is never logged.

import {
  allowPdfResource, contentDisposition, parseJson, PDF_MAX_BODY, PDF_OPTIONS, PDF_READY_TIMEOUT, PDF_RENDER_PATH,
  PDF_VIEWPORT, PdfInputError, pdfInitScript, readLimitedBody, validatePdfRequest,
} from "../projects/itinerary-builder/site/pdf/contract.js";

export const PDF_PATH = "/itinerary/api/pdf";

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...headers },
});

export async function handlePdf(request, env) {
  if (request.method !== "POST") return json(405, { error: "Use POST." }, { allow: "POST" });
  if (!env.BROWSER) return json(501, { error: "pdf-unavailable" });
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return json(403, { error: "Cross-origin requests are not allowed." });
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return json(415, { error: "Send application/json." });

  let input;
  let fileName;
  try {
    if (Number(request.headers.get("content-length")) > PDF_MAX_BODY) throw new PdfInputError("The PDF request is too large.", 413);
    ({ input, fileName } = validatePdfRequest(parseJson(await readLimitedBody(request))));
  } catch (error) {
    if (error instanceof PdfInputError) return json(error.status, { error: error.message });
    return json(400, { error: "Could not read the request." });
  }

  let browser;
  try {
    // Loaded only here, so every other route stays free of the Puppeteer bundle at start-up.
    const { default: puppeteer } = await import("@cloudflare/puppeteer");
    browser = await puppeteer.launch(env.BROWSER);
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport(PDF_VIEWPORT);
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    await page.setRequestInterception(true);
    page.on("request", (pending) => {
      if (allowPdfResource(pending.url(), url.origin)) void pending.continue();
      else void pending.abort("blockedbyclient");
    });
    await page.evaluateOnNewDocument(pdfInitScript(input));
    await page.goto(`${url.origin}/itinerary/${PDF_RENDER_PATH}`, { waitUntil: "load", timeout: PDF_READY_TIMEOUT });
    await page.waitForFunction(() => document.documentElement.dataset.pdfReady, { timeout: PDF_READY_TIMEOUT });
    const ready = await page.evaluate(() => document.documentElement.dataset.pdfReady);
    if (ready !== "1") throw new Error("render route failed");
    const pdf = await page.pdf(PDF_OPTIONS);
    return new Response(pdf, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": contentDisposition(fileName),
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    });
  } catch (error) {
    console.error(`pdf render failed: ${String(error?.message ?? error).split("\n")[0].slice(0, 160)}`);
    return json(502, { error: "pdf-render-failed" });
  } finally {
    if (browser) await browser.close().catch(() => undefined);
  }
}
