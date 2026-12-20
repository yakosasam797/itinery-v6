import tokens from "@paryatech/ui/tokens.css?inline";
import customer from "./customer/customer.css?inline";
import paper from "./customer/customer-a4.css?inline";
import breakdown from "./customer/price-breakdown.css?inline";
import guide from "./trip-guide.css?inline";
import heritage from "./heritage-atlas.css?inline";
import rajasthan from "./journey-rajasthan.css?inline";
import bali from "./journey-bali.css?inline";
import { inlineAsset } from "./operations-export";

export async function downloadBrandedItinerary(preview: HTMLElement) {
  const doc = document.implementation.createHTMLDocument(preview.querySelector("h1")?.textContent || "Travel itinerary");
  doc.documentElement.lang = "en";
  const viewport = doc.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width, initial-scale=1";
  doc.head.append(viewport);
  const clone = doc.importNode(preview, true);
  for (const element of clone.querySelectorAll(".cx-paper, .cx-rail-controls, .cx-bali-list-toggle, .cx-price-accept, .cx-more, [data-kind='video'], style, link[rel='preload']")) element.remove();
  for (const element of clone.querySelectorAll(".cx-extra-grid[hidden]")) element.removeAttribute("hidden");
  for (const details of clone.querySelectorAll("details")) details.open = true;
  clone.querySelector("#price-breakdown")?.setAttribute("data-expanded", "true");
  for (const control of clone.querySelectorAll("button")) {
    if (!control.classList.contains("cx-picture")) { control.remove(); continue; }
    const picture = doc.createElement("span");
    picture.className = control.className;
    picture.append(...control.childNodes);
    control.replaceWith(picture);
  }
  const encoded = new Map<string, Promise<string>>();
  const asset = (url: string) => {
    if (!encoded.has(url)) encoded.set(url, inlineAsset(url));
    return encoded.get(url)!;
  };
  await Promise.all([...clone.querySelectorAll("img")].map(async (image) => {
    const src = image.getAttribute("src");
    image.removeAttribute("srcset");
    image.removeAttribute("sizes");
    if (src) image.setAttribute("src", await asset(src));
  }));
  const fontRules = [...document.querySelectorAll("style[data-precedence='brand']"), ...preview.querySelectorAll("style")]
    .map(({ textContent }) => textContent ?? "").join("\n");
  const fonts = await Promise.all([...fontRules.matchAll(/url\(["']?([^)"']+)["']?\)/g)]
    .map(async ([match, url]) => [match, "url(" + await asset(url) + ")"] as const));
  const style = doc.createElement("style");
  style.textContent = [tokens, customer, guide, heritage, rajasthan, bali, paper, breakdown,
    fonts.reduce((rules, [original, embedded]) => rules.replace(original, embedded), fontRules),
    "body{margin:0}*,*::before,*::after{box-sizing:border-box}.cx-picture{pointer-events:none}.cx-itinerary .cx-day[data-filtered]{display:grid}.cx-bali-day-grid{height:auto!important} .cx-bali-day-grid .cx-day{scroll-snap-align:start}",
  ].join("\n");
  doc.head.append(style);
  const main = doc.createElement("main");
  main.append(clone);
  doc.body.append(main);
  const url = URL.createObjectURL(new Blob(["<!doctype html>" + doc.documentElement.outerHTML], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = (doc.title.replace(/[^a-z0-9]+/gi, "-") || "itinerary") + ".html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
