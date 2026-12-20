// V4 · F customer PDF: the one request contract shared by the local renderer (site/pdf/dev-renderer.ts, a Vite
// dev-server middleware) and the Cloudflare Worker (worker/pdf.js). Plain JavaScript with no imports, so the
// Worker can bundle it as is.
//
//   POST <base>api/pdf   { document, layout, brand?, optionId?, familyId?, complete?, omitOnlineLink?, fileName? }
//   → 200 application/pdf, Content-Disposition: attachment; filename="<fileName>.pdf"
//   → 400 { error }  bad input   · 413 too large   · 501 { error: "pdf-unavailable" } (no renderer)   · 502 render failed
//
// Proposals live in the planner's browser (localStorage), so the renderer can't load one by id: the browser sends
// the customer document it is showing, and the renderer injects it into the render route as window.__PARYATECH_PDF__.

/** The four customer templates, in the order of customer-preview-layouts.ts. */
export const PDF_LAYOUTS = ["trip-guide", "heritage-atlas", "journey-rajasthan", "journey-bali"];

/** The render route, relative to the itinerary app's base URL. F only: `version=r`. */
export const PDF_RENDER_PATH = "proposal.html?version=r&pdfRender=1";

/** A brand kit may embed an uploaded logo and fonts as data URLs (up to 1.5 MB each, see brand-storage.ts). */
export const PDF_MAX_BODY = 8 * 1024 * 1024;

/** How long the renderer waits for `html[data-pdf-ready]` before giving up. */
export const PDF_READY_TIMEOUT = 45_000;

/** A4 at 96 px per inch, the width the render route lays out at. */
export const PDF_VIEWPORT = { width: 794, height: 1123 };

/** page.pdf options shared by Playwright and Puppeteer. The footer comes from the print CSS (@page margin boxes). */
export const PDF_OPTIONS = { format: "A4", printBackground: true, preferCSSPageSize: true };

export class PdfInputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Keys that only staff records carry. The customer document never has them; one arriving here means the caller sent
// a staff record, so the request is refused instead of being printed.
const PRIVATE_KEYS = new Set([
  "cost", "costs", "unitcost", "netcost", "net", "netrate", "netprice", "buyprice", "buyrate", "margin", "marginpercent",
  "markup", "markuppercent", "supplier", "supplierid", "suppliername", "suppliers", "vendor", "vendorid", "vendorname",
  "vendors", "internalnote", "internalnotes", "opsnote", "opsnotes", "operations", "privatenote", "privatenotes",
  "staffnote", "staffnotes", "ratecard", "ratecardid", "costing",
]);

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const safeId = (value) => typeof value === "string" && /^[\w.:-]{1,120}$/.test(value);

const isPrivateKey = (key) => PRIVATE_KEYS.has(key.toLowerCase().replace(/[_-]/g, ""));

/**
 * A copy without staff-only keys. The browser runs this before sending: the customer page never reads those fields,
 * but sample records keep them next to the customer copy, and they must not leave the planner's browser.
 */
export function withoutStaffFields(value) {
  if (Array.isArray(value)) return value.map(withoutStaffFields);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !isPrivateKey(key)).map(([key, child]) => [key, withoutStaffFields(child)]));
}

/** Throws when a staff-only key appears anywhere in the document. Also bounds depth and size. */
export function assertCustomerSafe(value) {
  let nodes = 0;
  const visit = (node, depth, path) => {
    if (++nodes > 200_000) throw new PdfInputError("The document is too large.", 413);
    if (depth > 24) throw new PdfInputError("The document is nested too deeply.");
    if (Array.isArray(node)) { node.forEach((item, index) => visit(item, depth + 1, `${path}[${index}]`)); return; }
    if (!isRecord(node)) return;
    for (const [key, child] of Object.entries(node)) {
      if (isPrivateKey(key)) throw new PdfInputError(`Staff-only field ${path}.${key} can't go into a customer PDF.`);
      visit(child, depth + 1, `${path}.${key}`);
    }
  };
  visit(value, 0, "document");
}

/** "Bali Family Holiday · Comfort" → "Bali-Family-Holiday-Comfort". Letters and digits only, never empty. */
export function pdfFileName(value) {
  const name = typeof value === "string" ? value.normalize("NFC").replace(/\.pdf$/i, "") : "";
  return name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 120).replace(/-+$/, "") || "Travel-itinerary";
}

export function contentDisposition(fileName) {
  const ascii = fileName.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "Travel-itinerary";
  return `attachment; filename="${ascii}.pdf"; filename*=UTF-8''${encodeURIComponent(`${fileName}.pdf`)}`;
}

/**
 * Checks the request body and returns the render input (what the render route reads from window.__PARYATECH_PDF__)
 * plus the file name. Throws PdfInputError with a status for anything else.
 */
export function validatePdfRequest(body) {
  if (!isRecord(body)) throw new PdfInputError("Send a JSON object.");
  const { document, layout, brand, optionId, familyId, complete, omitOnlineLink, fileName } = body;
  if (!isRecord(document)) throw new PdfInputError("document must be the customer document object.");
  if (typeof document.title !== "string" || !document.title.trim() || document.title.length > 300) throw new PdfInputError("document.title is required.");
  if (!Array.isArray(document.days) || document.days.length > 90) throw new PdfInputError("document.days must be a list of days.");
  if (!PDF_LAYOUTS.includes(layout)) throw new PdfInputError(`layout must be one of ${PDF_LAYOUTS.join(", ")}.`);
  if (brand !== undefined && brand !== null && !isRecord(brand)) throw new PdfInputError("brand must be a brand kit object.");
  if (optionId !== undefined && optionId !== null && !safeId(optionId)) throw new PdfInputError("optionId is not a valid option id.");
  if (familyId !== undefined && familyId !== null && !safeId(familyId)) throw new PdfInputError("familyId is not a valid family id.");
  if (complete !== undefined && typeof complete !== "boolean") throw new PdfInputError("complete must be true or false.");
  if (omitOnlineLink !== undefined && typeof omitOnlineLink !== "boolean") throw new PdfInputError("omitOnlineLink must be true or false.");
  if (fileName !== undefined && typeof fileName !== "string") throw new PdfInputError("fileName must be text.");
  assertCustomerSafe(document);
  if (isRecord(brand)) assertCustomerSafe(brand);
  const name = pdfFileName(fileName ?? document.title);
  return {
    input: { document, layout, brand: isRecord(brand) ? brand : undefined, optionId: optionId || undefined, familyId: familyId || undefined,
      complete: complete ?? true, omitOnlineLink, fileName: name },
    fileName: name,
  };
}

/** Reads a request body as text, refusing anything over PDF_MAX_BODY. Works on a Fetch Request or a Node stream. */
export async function readLimitedBody(source) {
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  const iterable = source.body && typeof source.body.getReader === "function" ? streamChunks(source.body) : source;
  for await (const chunk of iterable) {
    const bytes = typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk;
    size += bytes.byteLength;
    if (size > PDF_MAX_BODY) throw new PdfInputError("The PDF request is too large.", 413);
    text += decoder.decode(bytes, { stream: true });
  }
  return text + decoder.decode();
}

async function* streamChunks(stream) {
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally { reader.releaseLock(); }
}

export function parseJson(text) {
  try { return JSON.parse(text); }
  catch { throw new PdfInputError("The body is not valid JSON."); }
}

const privateHost = (host) => /^(?:localhost|.*\.local|.*\.internal|0\.0\.0\.0|\[?::1?\]?|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|\[?f[cd][0-9a-f]*:.*)$/i.test(host);

/**
 * Which requests the headless page may make: its own origin, data/blob URLs and public https hosts (photos, fonts).
 * Everything else (private addresses, other local servers, plain http elsewhere) is blocked.
 */
export function allowPdfResource(url, origin) {
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  if (parsed.protocol === "data:" || parsed.protocol === "blob:" || parsed.protocol === "about:") return true;
  if (parsed.origin === origin) return true;
  return parsed.protocol === "https:" && !parsed.username && !parsed.password && !privateHost(parsed.hostname);
}

/** The init script that hands the input to the render route before any page script runs. */
export function pdfInitScript(input) {
  return `Object.defineProperty(window, "__PARYATECH_PDF__", { value: Object.freeze(${JSON.stringify(input).replace(/</g, "\\u003c")}), configurable: false });`;
}
