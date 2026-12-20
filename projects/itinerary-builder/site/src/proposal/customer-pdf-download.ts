import { toast } from "@paryatech/ui";
import type { BrandKit } from "../brand/brand-theme";
import { printCustomerItinerary } from "./customer-itinerary-print";
import type { CustomerPreviewLayout } from "./customer-preview-layouts";
import type { CustomerProposalDocument } from "./v4b/contracts";
import { pdfFileName, withoutStaffFields } from "../../pdf/contract.js";

// V4 · F "Save as PDF" / "Download PDF": ask the PDF service (POST <base>api/pdf, see site/pdf/contract.js) to render
// the customer document in headless Chrome, then download the file. Proposals live in this browser, so the request
// carries the customer document itself. When the service is off (501), unreachable, or answers with anything but a
// PDF, it falls back to the print dialog path that A–E use.

export interface CustomerPdfRequest {
  /** The customer document the page renders. Staff-only keys are removed again before it leaves the browser. */
  document: CustomerProposalDocument;
  layout: CustomerPreviewLayout;
  brand: BrandKit;
  complete: boolean;
  omitOnlineLink?: boolean;
  optionId?: string;
  familyId?: string;
}

export const pdfServiceOffCopy = "PDF service isn't on yet, opening print instead";
export const pdfFailedCopy = "Couldn't make the PDF here, opening print instead";

/** The file name the print path uses for the window title: the cover title plus the chosen option, e.g. "Bali-Family-Holiday-Comfort". */
export function customerPdfName(article: HTMLElement) {
  const title = article.querySelector("h1")?.textContent?.trim() || "Travel itinerary";
  return pdfFileName([title, article.dataset.optionName].filter(Boolean).join(" "));
}

/** The JSON body for the PDF service. Exported so tests can check exactly what leaves the browser. */
export function customerPdfPayload(request: CustomerPdfRequest, fileName: string) {
  return {
    document: withoutStaffFields(request.document), layout: request.layout, brand: request.brand,
    optionId: request.optionId, familyId: request.familyId, complete: request.complete, omitOnlineLink: request.omitOnlineLink,
    fileName: pdfFileName(fileName),
  };
}

function save(blob: Blob, fileName: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = `${fileName}.pdf`;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

async function isPdf(blob: Blob) {
  return new TextDecoder().decode(await blob.slice(0, 5).arrayBuffer()) === "%PDF-";
}

/** Downloads the server-rendered PDF, or opens the print dialog with a toast. Resolves with what happened. */
export async function downloadCustomerPdf(request: CustomerPdfRequest, article: HTMLElement): Promise<"pdf" | "print"> {
  // The standalone file (scripts/build-standalone.mjs) has no server: it prints with the same F print CSS straight away.
  if (import.meta.env.VITE_STANDALONE === true) {
    await printCustomerItinerary(article);
    return "print";
  }
  const fileName = customerPdfName(article);
  let fallback = pdfServiceOffCopy;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}api/pdf`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/pdf" },
      body: JSON.stringify(customerPdfPayload(request, fileName)),
    });
    const blob = response.ok && /^application\/pdf\b/i.test(response.headers.get("content-type") ?? "") ? await response.blob() : undefined;
    if (blob && await isPdf(blob)) {
      save(blob, fileName);
      return "pdf";
    }
    // 501: no renderer on this host. 404/405: a static host without the route. Anything else is a failed render.
    if (![404, 405, 501].includes(response.status) && !(response.ok && !blob)) fallback = pdfFailedCopy;
  } catch {
    // Offline or the service is unreachable.
  }
  toast({ title: fallback });
  await printCustomerItinerary(article);
  return "print";
}
