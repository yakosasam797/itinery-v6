import { OperationsDocument } from "./operations-document";
import {
  ReferencePresentation,
  referenceAssets,
} from "./reference-presentation";
import type { PlannerProposal } from "./direction-model";
import tokens from "../../../src/tokens.css?inline";
import customerStyles from "./elevation.css?inline";
import referenceSourceStyles from "./reference-presentation-source.css?inline";
import referenceStyles from "./reference-presentation.css?inline";
import onest from "@fontsource-variable/onest/files/onest-latin-wght-normal.woff2?url";
import publicSans from "@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2?url";

export async function inlineAsset(url: string): Promise<string> {
  if (!url || url.startsWith("data:")) return url;
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(
      "An image or font could not be downloaded. Try again when all proposal images are available.",
    );
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error("Could not read a proposal asset."));
    reader.readAsDataURL(blob);
  });
}
export async function downloadCustomerDocument(
  proposal: PlannerProposal,
  variant: "standard" | "reference" = "standard",
) {
  const p = structuredClone(proposal);
  const urls = [
    ...new Set(
      [
        p.cover,
        ...(variant === "reference"
          ? [
              referenceAssets.logo,
              ...(/shimla|manali|himachal/i.test(
                p.destination + " " + p.days.map((d) => d.location).join(" "),
              )
                ? [
                    referenceAssets.shimla,
                    referenceAssets.manali,
                    referenceAssets.snow,
                  ]
                : []),
            ]
          : []),
        ...p.days.flatMap((d) => [
          d.image || "",
          ...d.services.map((s) => s.image),
        ]),
      ].filter(Boolean),
    ),
  ];
  const encoded = new Map(
    await Promise.all(
      urls.map(async (url) => [url, await inlineAsset(url)] as const),
    ),
  );
  const fonts = await Promise.all([
    inlineAsset(onest),
    inlineAsset(publicSans),
  ]);
  p.cover = encoded.get(p.cover) || "";
  p.days = p.days.map((d) => ({
    ...d,
    image: encoded.get(d.image || "") || "",
    services: d.services.map((s) => ({
      ...s,
      image: encoded.get(s.image) || "",
    })),
  }));
  const { renderToStaticMarkup } = await import("react-dom/server");
  const markup = renderToStaticMarkup(
    variant === "reference" ? (
      <ReferencePresentation
        p={p}
        compact
        readOnly
        assets={Object.fromEntries(encoded)}
      />
    ) : (
      <OperationsDocument p={p} compact />
    ),
  );
  const title = p.title.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
  const extra =
    variant === "reference"
      ? `${referenceSourceStyles}\n${referenceStyles}\nmain{max-width:none}.fcp-utilities,.fcp-watch-film,.fcp-text-link,.fcp-journal-photo>.pb-icon,.cpe-stack-choice,.fcp-response-actions,.fcp-price-panel>.pt-button{display:none!important}.fcp-journal-photo{pointer-events:none}.fcp-root{color:#16181d;background:#e4e0db}.pt-icon{display:inline-block;width:18px;height:18px}.fcp-root button{cursor:pointer}.fcp-root button:focus-visible{outline:2px solid #0f6e63;outline-offset:3px}.fcp-root .fcp-side-rail{max-height:none}.reference-day{position:relative!important;top:auto!important}.fcp-root .fcp-price-panel{border-radius:16px}.fcp-root .fcp-document{box-sizing:border-box}`
      : "";
  const navigation =
    variant === "reference"
      ? `<script>document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var targets=['introduction','itinerary','pricing','decision'];var nav=b.closest('.fcp-section-nav');var day=b.closest('.fcp-date-rail,.fcp-outline');var target=nav?targets[Array.from(nav.querySelectorAll('button')).indexOf(b)]:day?'day-'+Array.from(day.querySelectorAll('button')).indexOf(b):b.closest('.fcp-hero-explore')?'itinerary':b.closest('.fcp-trip-facts')?'pricing':null;if(target){document.querySelector('[data-section="'+target+'"]').scrollIntoView({behavior:'smooth'});}});</script>`
      : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${tokens}\n@font-face{font-family:Onest;src:url('${fonts[0]}') format('woff2');font-weight:100 900}@font-face{font-family:'Public Sans';src:url('${fonts[1]}') format('woff2');font-weight:100 900}${customerStyles}\nbody{margin:0;background:var(--pt-color-bg-muted)}main{max-width:520px;margin:0 auto;background:var(--pt-color-bg-surface)}.pe-travel-response button,.pe-travel-response>small{display:none}.pe-travel-document{padding-bottom:0}${extra}</style></head><body><main>${markup}</main>${navigation}</body></html>`;
  const url = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${p.title.replace(/[^a-z0-9]/gi, "-") || "proposal"}.html`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
