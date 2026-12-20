import type { Connect, Plugin, ViteDevServer, PreviewServer } from "vite";
import type { Browser } from "@playwright/test";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  allowPdfResource, contentDisposition, parseJson, PDF_OPTIONS, PDF_READY_TIMEOUT, PDF_RENDER_PATH, PDF_VIEWPORT,
  PdfInputError, pdfInitScript, readLimitedBody, validatePdfRequest,
} from "./contract.js";

// V4 · F local PDF renderer: POST <base>api/pdf on the itinerary dev server (and through the 5178 entrance proxy,
// /itinerary/api/pdf). Same contract as the Cloudflare Worker (worker/pdf.js, site/pdf/contract.js).
// Playwright's Chromium is launched once, on the first request, and reused; every render gets a fresh context
// (empty storage) that opens the render route on this same dev server.

let browser: Promise<Browser> | undefined;
let active = 0;
const waiting: (() => void)[] = [];
const MAX_PARALLEL = 2;

function launch() {
  browser ??= import("@playwright/test").then(({ chromium }) => chromium.launch()).then((started) => {
    started.on("disconnected", () => { browser = undefined; });
    return started;
  }, (error) => { browser = undefined; throw error; });
  return browser;
}

async function slot<T>(work: () => Promise<T>) {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try { return await work(); }
  finally { active--; waiting.shift()?.(); }
}

const loopback = /^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\])$/;

/** Dev only: same host, a loopback page (the 5178 entrance proxies here) or a team tunnel. */
function allowedOrigin(req: IncomingMessage) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const { host, hostname } = new URL(origin);
    return host === req.headers.host || loopback.test(hostname) || hostname.endsWith(".trycloudflare.com");
  } catch { return false; }
}

export async function renderPdf(renderUrl: string, input: unknown) {
  return slot(async () => {
    const context = await (await launch()).newContext({ viewport: PDF_VIEWPORT, colorScheme: "light", locale: "en-IN" });
    try {
      const origin = new URL(renderUrl).origin;
      await context.route("**/*", (route) => allowPdfResource(route.request().url(), origin) ? route.continue() : route.abort("blockedbyclient"));
      await context.addInitScript({ content: pdfInitScript(input as never) });
      const page = await context.newPage();
      await page.goto(renderUrl, { waitUntil: "load", timeout: PDF_READY_TIMEOUT });
      await page.waitForFunction(() => document.documentElement.dataset.pdfReady, null, { timeout: PDF_READY_TIMEOUT });
      const state = await page.evaluate(() => [document.documentElement.dataset.pdfReady, document.documentElement.dataset.pdfError]);
      if (state[0] !== "1") throw new Error(`Render route failed: ${state[1] ?? "unknown"}`);
      return await page.pdf(PDF_OPTIONS);
    } finally {
      await context.close();
    }
  });
}

function middleware(base: string, origin: () => string): Connect.NextHandleFunction {
  const paths = new Set([`${base}api/pdf`, "/itinerary/api/pdf"]);
  return (req: IncomingMessage, res: ServerResponse, next) => {
    if (!paths.has((req.url ?? "").split("?")[0])) return next();
    const fail = (status: number, error: string) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.setHeader("cache-control", "no-store");
      res.end(JSON.stringify({ error }));
    };
    if (req.method !== "POST") { res.setHeader("allow", "POST"); return fail(405, "Use POST."); }
    if (!allowedOrigin(req)) return fail(403, "Cross-origin requests are not allowed.");
    if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) return fail(415, "Send application/json.");
    void (async () => {
      try {
        const declared = Number(req.headers["content-length"]);
        if (Number.isFinite(declared) && declared > 8 * 1024 * 1024) throw new PdfInputError("The PDF request is too large.", 413);
        const { input, fileName } = validatePdfRequest(parseJson(await readLimitedBody(req)));
        const pdf = await renderPdf(`${origin()}${base}${PDF_RENDER_PATH}`, input);
        res.statusCode = 200;
        res.setHeader("content-type", "application/pdf");
        res.setHeader("content-disposition", contentDisposition(fileName));
        res.setHeader("cache-control", "no-store");
        res.setHeader("content-length", String(pdf.length));
        res.end(pdf);
      } catch (error) {
        // Never log the document: it is a customer's trip.
        if (error instanceof PdfInputError) return fail(error.status, error.message);
        console.error(`[pdf] render failed: ${error instanceof Error ? error.message.split("\n")[0] : "unknown error"}`);
        fail(502, "pdf-render-failed");
      }
    })();
  };
}

function serverOrigin(server: ViteDevServer | PreviewServer) {
  const local = server.resolvedUrls?.local[0];
  if (local) return new URL(local).origin;
  const address = server.httpServer?.address();
  return typeof address === "object" && address ? `http://127.0.0.1:${address.port}` : "http://127.0.0.1:5196";
}

export function pdfRenderApi(): Plugin {
  return {
    name: "itinerary-pdf-render-api",
    configureServer(server) {
      server.middlewares.use(middleware(server.config.base, () => serverOrigin(server)));
      server.httpServer?.on("close", () => { void browser?.then((started) => started.close()).catch(() => undefined); });
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(server.config.base, () => serverOrigin(server)));
    },
  };
}
