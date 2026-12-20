import { useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "../../../src/theme";
import { brandStorageKey, validateBrandKit } from "../brand/brand-storage";
import { exampleBrandId, exampleBrands } from "../brand/example-brand-kit";
import { CustomerDecisionPreview } from "./customer-decision-preview";
import { preparePrintItinerary } from "./customer-itinerary-print";
import { customerPreviewLayout } from "./customer-preview-layouts";
import { customerTemplateExamples } from "./example-journey-atlas";
import { withExampleOptions } from "./customer/example-options";
import { VariantContext } from "./variant";
import type { CustomerProposalDocument } from "./v4b/contracts";
import type { PdfRenderInput } from "../../pdf/contract";

// V4 · F server-rendered PDF: `proposal.html?version=r&pdfRender=1`.
// Headless Chrome (site/pdf/dev-renderer.ts locally, worker/pdf.js on Cloudflare) injects window.__PARYATECH_PDF__
// before load. This page renders only the customer document, then prints a copy of it exactly like the print dialog
// path (printCustomerItinerary): the same DOM transforms, <body class="customer-print-document">, light theme.
// It sets <html data-pdf-ready="1"> when fonts and every image are decoded ("error" plus data-pdf-error on failure).
// Without an injected input, `&examplePreview=<layout>&brand=<id>&tier=<option>` prints a template example, so the
// A4 CSS can be checked with page.pdf on a plain URL.

declare global {
  interface Window { __PARYATECH_PDF__?: PdfRenderInput }
}

type Setup = { document: CustomerProposalDocument; layout: ReturnType<typeof customerPreviewLayout>; complete: boolean; omitOnlineLink?: boolean; title?: string };

function setup(url: URL): Setup {
  const injected = window.__PARYATECH_PDF__;
  if (injected) {
    if (injected.brand) {
      // The headless context starts with empty storage. The kit goes where every brand read looks first, so the
      // document, its online link and the planner's email domain all follow the brand the planner chose.
      localStorage.setItem(brandStorageKey, JSON.stringify(validateBrandKit(injected.brand)));
      url.searchParams.delete("brand");
    }
    select(url, injected.optionId, injected.familyId);
    const document = injected.document as unknown as CustomerProposalDocument;
    return { document: injected.brand ? { ...document, brandKit: validateBrandKit(injected.brand) } : document,
      layout: customerPreviewLayout(injected.layout), complete: injected.complete !== false, omitOnlineLink: injected.omitOnlineLink, title: injected.fileName };
  }
  const example = url.searchParams.get("examplePreview");
  if (example === null) throw new Error("No PDF input: the renderer injects window.__PARYATECH_PDF__.");
  const layout = customerPreviewLayout(example, url.searchParams.get("trip"));
  const brand = exampleBrandId(url.searchParams.get("brand"));
  const document = withExampleOptions(customerTemplateExamples[layout]);
  return { document: brand ? { ...document, brandKit: exampleBrands[brand].kit } : document, layout, complete: true };
}

/** The customer page reads the chosen option and family from the URL (`tier`, `family`). */
function select(url: URL, optionId?: string, familyId?: string) {
  for (const [key, value] of [["tier", optionId], ["family", familyId]] as const) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(null, "", url);
}

function Rendered({ onRendered, children }: { onRendered: () => void; children: ReactNode }) {
  useEffect(onRendered, [onRendered]);
  return children;
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** Waits until every image under `root` is decoded and the fonts are ready, also for images that appear meanwhile. */
async function settle(root: ParentNode, deadline: number) {
  let previous = -1;
  for (let round = 0; round < 6 && Date.now() < deadline; round++) {
    const images = [...root.querySelectorAll("img")];
    for (const image of images) image.loading = "eager";
    const decoded = Promise.allSettled(images.map((image) => image.decode()));
    await Promise.race([Promise.all([decoded, document.fonts.ready]), new Promise((resolve) => setTimeout(resolve, Math.max(0, deadline - Date.now())))]);
    await frame();
    if (images.length === previous) return;
    previous = images.length;
  }
}

/** Paper prints far denser than a 1x screen, so a srcset pick for the CSS size comes out soft. Every photo in the
 *  printed copy uses its largest source instead (the biggest `w` or `x` candidate of the img and its <picture>). */
function useLargestSources(root: ParentNode) {
  const candidates = (srcset: string) => srcset.split(/,\s+/).map((entry) => {
    const [url, descriptor = "1x"] = entry.trim().split(/\s+/);
    return { url, size: Number.parseFloat(descriptor) * (descriptor.endsWith("x") ? 10_000 : 1) };
  }).filter(({ url, size }) => url && Number.isFinite(size));
  for (const image of root.querySelectorAll("img")) {
    const picture = image.parentElement instanceof HTMLPictureElement ? image.parentElement : null;
    const sources = picture ? [...picture.querySelectorAll("source")] : [];
    const best = [image.srcset, ...sources.map((source) => source.srcset)].flatMap(candidates).sort((a, b) => b.size - a.size)[0];
    if (!best) continue;
    // A fresh element, so the browser does not keep the density of the srcset pick it already made.
    const fresh = image.cloneNode() as HTMLImageElement;
    fresh.removeAttribute("srcset");
    fresh.removeAttribute("sizes");
    fresh.src = best.url;
    for (const source of sources) source.remove();
    image.replaceWith(fresh);
  }
}

function fileTitle(article: HTMLElement) {
  const title = article.querySelector("h1")?.textContent?.trim() || "Travel itinerary";
  const option = article.dataset.optionName;
  return (option ? `${title}-${option}` : title).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

export async function renderPdfDocument(container: HTMLElement) {
  const html = document.documentElement;
  html.dataset.theme = "light";
  html.dataset.pdfRender = "1";
  const deadline = Date.now() + 30_000;
  try {
    const url = new URL(location.href);
    const { document: proposal, layout, complete, omitOnlineLink, title } = setup(url);
    const root = createRoot(container);
    await new Promise<void>((resolve) => root.render(
      <VariantContext.Provider value="B"><ThemeProvider theme="light">
        <Rendered onRendered={resolve}>
          <main className="cx-public"><CustomerDecisionPreview proposal={proposal} complete={complete} layout={layout} onlineUrl={omitOnlineLink ? "" : undefined} showPdfControl={false} /></main>
        </Rendered>
      </ThemeProvider></VariantContext.Provider>,
    ));
    await settle(container, deadline);
    const article = container.querySelector<HTMLElement>("article.cx-itinerary");
    if (!article) throw new Error("The customer document did not render.");
    document.title = title || fileTitle(article);

    // Print a static copy, as the print dialog path does, so nothing React does later can move the pages.
    const copy = article.cloneNode(true) as HTMLElement;
    preparePrintItinerary(copy, true);
    useLargestSources(copy);
    root.unmount();
    container.remove();
    document.body.className = "customer-print-document";
    document.body.append(copy);
    await settle(copy, deadline + 10_000);
    html.dataset.pdfReady = "1";
  } catch (error) {
    html.dataset.pdfError = error instanceof Error ? error.message.slice(0, 200) : "render failed";
    html.dataset.pdfReady = "error";
  }
}
