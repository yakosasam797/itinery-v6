import "./customer-print.css";

function groupBaliPostcards(itinerary: HTMLElement) {
  if (itinerary.dataset.customerVariant !== "B") return;
  const grid = itinerary.querySelector(".cx-bali-day-grid");
  if (!grid) return;
  const cards = [...grid.querySelectorAll(":scope > .cx-bali-card")];
  for (let index = 0; index < cards.length; index += 3) {
    const row = itinerary.ownerDocument.createElement("div");
    row.className = "cx-b-print-postcards";
    grid.append(row);
    row.append(...cards.slice(index, index + 3));
  }
}

/**
 * The DOM changes a printed copy needs: Bali postcards grouped in threes, every <details> open, lightbox buttons
 * replaced by plain photo boxes (.customer-print-photo) and every image loaded eagerly. Run it on a copy of the
 * customer article, never on the live React tree. Used by the print dialog path and by the V4 · F PDF render route.
 */
export function preparePrintItinerary(itinerary: HTMLElement, branded = itinerary.hasAttribute("data-customer-template")) {
  const printDocument = itinerary.ownerDocument;
  groupBaliPostcards(itinerary);
  for (const section of itinerary.querySelectorAll("details")) section.open = true;
  // Keep the photographs while removing their screen-only lightbox controls.
  for (const button of itinerary.querySelectorAll(branded ? "button.cx-picture:has(img)" : "figure button:has(img), .fcp-journal-photo")) {
    const photo = printDocument.createElement("div");
    photo.className = button.className;
    if (button instanceof HTMLElement && button.dataset.kind) photo.dataset.kind = button.dataset.kind;
    photo.classList.add("customer-print-photo");
    photo.append(...button.childNodes);
    button.replaceWith(photo);
  }
  const images = Array.from(itinerary.querySelectorAll("img"));
  for (const image of images) image.loading = "eager";
  return images;
}

/** Print the customer document alone, even when it is embedded in the staff workspace. */
export async function printCustomerItinerary(preview: HTMLElement) {
  if (document.querySelector(".customer-itinerary-print-frame")) return;
  const frame = document.createElement("iframe");
  const branded = preview.hasAttribute("data-customer-template");
  frame.className = "customer-itinerary-print-frame";
  frame.title = "Printable customer itinerary";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  document.body.append(frame);
  let cleanup = () => frame.remove();
  try {
    const printWindow = frame.contentWindow;
    const printDocument = frame.contentDocument;
    if (!printWindow || !printDocument) throw new Error("Print preview is unavailable");

    // An empty iframe starts in quirks mode. Use the same box model as the proposal.
    printDocument.open();
    printDocument.write("<!doctype html>");
    printDocument.close();
    printDocument.documentElement.lang = document.documentElement.lang || "en";
    printDocument.documentElement.dataset.theme = "light";
    printDocument.body.className = "customer-print-document";
    const title = preview.querySelector("h1")?.textContent?.trim() || "Travel itinerary";
    const option = preview.dataset.optionName;
    printDocument.title = option ? `${title}-${option}`.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") : title;
    const base = printDocument.createElement("base");
    base.href = document.baseURI;
    printDocument.head.append(base);

    const stylesheetLoads: Promise<void>[] = [];
    for (const source of document.querySelectorAll("style, link[rel=stylesheet]")) {
      const sheet = printDocument.importNode(source, true);
      if (sheet.tagName === "LINK") {
        stylesheetLoads.push(new Promise((resolve) => {
          sheet.addEventListener("load", () => resolve(), { once: true });
          sheet.addEventListener("error", () => resolve(), { once: true });
        }));
      }
      printDocument.head.append(sheet);
    }

    const itinerary = printDocument.importNode(preview, true);
    const images = preparePrintItinerary(itinerary, branded);
    printDocument.body.append(itinerary);

    let loadTimeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const assets = Promise.allSettled([
        ...images.map((image) => image.decode()),
        Promise.all(stylesheetLoads).then(() => {
          itinerary.getBoundingClientRect();
          return printDocument.fonts.ready;
        }),
      ]);
      await Promise.race([assets, new Promise<void>((resolve) => { loadTimeout = setTimeout(resolve, 5000); })]);
    } finally {
      clearTimeout(loadTimeout);
    }

    const previousTitle = document.title;
    const printTitle = printDocument.title;
    document.title = printTitle;
    cleanup = () => {
      clearTimeout(cleanupTimeout);
      if (document.title === printTitle) document.title = previousTitle;
      frame.remove();
    };
    const cleanupTimeout = setTimeout(cleanup, 300000);
    printWindow.addEventListener("afterprint", cleanup, { once: true });
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}
