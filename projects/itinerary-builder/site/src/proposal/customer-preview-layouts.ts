import { bVersion, isVariantB, isVariantC, round4Version } from "./variant.ts";
import { readBrandKit } from "../brand/brand-storage.ts";
import { brandHost } from "../brand/example-brand-kit.ts";

export const customerPreviewLayouts = [
  { value: "trip-guide", label: "Trip guide", description: "A practical day-by-day plan." },
  { value: "heritage-atlas", label: "Heritage atlas", description: "Arched photos and a travel ledger." },
  { value: "journey-rajasthan", label: "Journey atlas · Rajasthan", description: "A magazine-style road trip." },
  { value: "journey-bali", label: "Journey atlas · Bali", description: "An easy browse in postcards." },
] as const;

export type CustomerPreviewLayout = (typeof customerPreviewLayouts)[number]["value"];

export function customerPreviewLayout(value: string | null | undefined, trip?: string | null): CustomerPreviewLayout {
  if (value === "journey-atlas") return trip === "bali" ? "journey-bali" : "journey-rajasthan";
  return customerPreviewLayouts.find((layout) => layout.value === value)?.value ?? "trip-guide";
}

export function exampleCustomerPreviewUrl(layout: CustomerPreviewLayout) {
  const url = new URL(location.href);
  url.search = `?version=${round4Version(url.searchParams)}&customerPreview=1&examplePreview=${layout}`;
  url.hash = "";
  return url.href;
}

function publicHttpsUrl(value: string | undefined) {
  const url = value && URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password) return;
  const host = url.hostname;
  if (!host.includes(".") || /(^|\.)(localhost|local)$|^\d+\.\d+\.\d+\.\d+$/.test(host)) return;
  return url;
}

export function customerOnlineUrl(id: string, publishedUrl?: string) {
  const configured = publicHttpsUrl(import.meta.env.VITE_CUSTOMER_PUBLIC_BASE_URL);
  const published = publicHttpsUrl(publishedUrl);
  if (!configured && published) {
    published.hash = "";
    if (isVariantB()) published.searchParams.set("version", bVersion());
    return published.href;
  }
  // V4 · C demo: the sample online link follows the selected sample agency's domain.
  const base = configured ?? new URL(`https://trips.${(isVariantC() && brandHost(readBrandKit())) || "flyhumaresaath.in"}/p/`);
  base.pathname = `${base.pathname.replace(/\/$/, "")}/${encodeURIComponent(id)}`;
  base.search = "";
  if (isVariantB()) base.searchParams.set("version", bVersion());
  base.hash = "";
  return base.href;
}
