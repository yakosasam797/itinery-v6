import media from "virtual:standalone-media";
import type { CustomerPreviewLayout } from "../customer-preview-layouts";
import { standaloneSearch } from "./standalone-document";
import { rewriteAssetUrls, standaloneBase, standaloneSourceAttribute } from "./standalone-urls";

// Imported first by standalone-main.tsx, before any proposal module runs:
// 1. Put the V4 · F customer-page query on the URL. Every `isVariant*` gate, the brand switch and the option and family
//    selection read `location.search`, so the page behaves exactly like `proposal.html?version=r&customerPreview=1&
//    examplePreview=<layout>&brand=travel-munk`. file: URLs may change their query in place.
// 2. Route every bundled public file to its data URI before the browser sees the URL (see standalone-urls.ts).

declare global {
  interface Window { __standaloneMissing?: string[] }
}

export const standaloneLayout = import.meta.env.VITE_STANDALONE_LAYOUT as CustomerPreviewLayout;

const url = new URL(location.href);
url.search = standaloneSearch(standaloneLayout, url.search);
try {
  history.replaceState(history.state, "", url);
} catch {
  // Chrome, Edge, Firefox and Safari all allow it; standalone-main.tsx shows a notice if the query did not stick.
}

const missing = (window.__standaloneMissing = [] as string[]);
const rewrite = (value: string) => rewriteAssetUrls(value, media, (path) => { if (!missing.includes(path)) missing.push(path); });
const rewriteAny = <T,>(value: T): T => (typeof value === "string" ? rewrite(value) as T : value);

function wrapSetter(target: object | undefined, property: string) {
  if (!target) return;
  const descriptor = Object.getOwnPropertyDescriptor(target, property);
  if (!descriptor?.set || !descriptor.configurable) return;
  const set = descriptor.set;
  Object.defineProperty(target, property, { ...descriptor, set(this: unknown, value: unknown) { set.call(this, rewriteAny(value)); } });
}

function wrapMethod<T extends object>(target: T | undefined, method: string, argument: number) {
  if (!target) return;
  const original = (target as Record<string, unknown>)[method];
  if (typeof original !== "function") return;
  (target as Record<string, unknown>)[method] = function (this: unknown, ...args: unknown[]) {
    args[argument] = rewriteAny(args[argument]);
    return original.apply(this, args);
  };
}

// Attributes and DOM properties that load a URL (React sets most through setAttribute). A rewritten `src` keeps its
// public path in `data-standalone-src`: the build makes CSS `[src$="..."]` selectors match that attribute too
// (the Travel Munk logo is sized by one).
const setAttribute = Element.prototype.setAttribute;
Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
  if (typeof value === "string" && value.includes(standaloneBase)) {
    if (name.toLowerCase() === "src") setAttribute.call(this, standaloneSourceAttribute, value);
    value = rewrite(value);
  }
  return setAttribute.call(this, name, value);
};
wrapMethod(Element.prototype, "setAttributeNS", 2);
for (const prototype of [HTMLImageElement.prototype, HTMLSourceElement.prototype, HTMLMediaElement.prototype]) {
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "src");
  if (!descriptor?.set || !descriptor.configurable) continue;
  const set = descriptor.set;
  Object.defineProperty(prototype, "src", { ...descriptor, set(this: Element, value: unknown) {
    if (typeof value === "string" && value.includes(standaloneBase)) setAttribute.call(this, standaloneSourceAttribute, value);
    set.call(this, rewriteAny(value));
  } });
}
for (const [prototype, properties] of [
  [HTMLImageElement.prototype, ["srcset"]],
  [HTMLSourceElement.prototype, ["srcset"]],
  [HTMLLinkElement.prototype, ["href"]],
  [HTMLAnchorElement.prototype, ["href"]],
  [HTMLVideoElement.prototype, ["poster"]],
] as const) for (const property of properties) wrapSetter(prototype, property);

// Inline styles (background images, custom properties) and stylesheet text (BrandFonts' @font-face rules).
wrapMethod(CSSStyleDeclaration.prototype, "setProperty", 1);
for (const property of Object.getOwnPropertyNames(CSSStyleDeclaration.prototype)) {
  if (/image|background|mask|content|cursor|cssText|src/i.test(property)) wrapSetter(CSSStyleDeclaration.prototype, property);
}
wrapSetter(Node.prototype, "textContent");
wrapSetter(Node.prototype, "nodeValue");
wrapSetter(CharacterData.prototype, "data");
wrapSetter(Element.prototype, "innerHTML");
wrapMethod(Document.prototype, "createTextNode", 0);
wrapMethod(CSSStyleSheet.prototype, "insertRule", 0);
wrapMethod(CSSStyleSheet.prototype, "replaceSync", 0);
wrapMethod(CSSStyleSheet.prototype, "replace", 0);

const fetchNative = window.fetch.bind(window);
window.fetch = (input, init) => fetchNative(typeof input === "string" ? rewrite(input) : input instanceof URL ? rewrite(input.href) : input, init);
