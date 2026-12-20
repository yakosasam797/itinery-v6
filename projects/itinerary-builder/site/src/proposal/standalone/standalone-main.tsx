// Must stay the first import: it sets the V4 · F query and the asset rewriter before any proposal module runs.
import { standaloneLayout } from "./standalone-env";
import React from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@paryatech/ui";
import legacyStyles from "../../../../src/styles.css?inline";
import "../proposal.css";
import "../versions.css";
import "@paryatech/ui/fonts.css";
import "@paryatech/ui/styles.css";
import { ThemeProvider } from "../../../../src/theme";
import { CustomerDecisionPreview } from "../customer-decision-preview";
import { customerOnlineUrl } from "../customer-preview-layouts";
import { isVariantF, VariantContext } from "../variant";
import { standaloneDocument, standaloneVersion } from "./standalone-document";

// The customer proposal page alone, as `proposal.html?version=r&customerPreview=1&examplePreview=<layout>&brand=travel-munk`
// renders it (customer-preview-route.tsx), without the staff workspace: one template example in the Travel Munk kit.
// scripts/build-standalone.mjs builds it into one self-contained HTML file per template.

// Same cascade as main.tsx on V4: the legacy reset sits in a layer below the public DS, with its overlay classes scoped.
const legacyStyle = document.createElement("style");
legacyStyle.textContent = `@layer itinerary-legacy { ${legacyStyles
  .replace(/\.pt-modal(?:--(?:md|lg))?(?=[\s{])/g, "$&[data-theme]")
  .replace(/\.pt-(?:radio|checkbox|switch)(?=\s*\{|\[)/g, "button$&")
  .replace(/\.pt-form-footer(?:--sticky)?(?=[\s,{])/g, "footer$&")} }`;
document.head.prepend(legacyStyle);
document.documentElement.dataset.theme = "light";

const proposal = standaloneDocument(standaloneLayout);
document.title = `${proposal.title} · ${proposal.brandKit?.agencyName ?? "Travel itinerary"}`;

function StandaloneProposal() {
  if (!isVariantF()) {
    return <main className="cx-public"><p role="alert">This browser blocked the page settings. Open the file in Chrome, Edge, Safari or Firefox.</p></main>;
  }
  return <ThemeProvider theme="light">
    <div className={`ps-version-workspace ps-ui-${standaloneVersion} ps-ui-n`} data-ui-version={standaloneVersion}>
      <VariantContext.Provider value="B">
        <main className="cx-public">
          <CustomerDecisionPreview proposal={proposal} layout={standaloneLayout} onlineUrl={customerOnlineUrl(standaloneLayout)} complete />
        </main>
        <Toaster />
      </VariantContext.Provider>
    </div>
  </ThemeProvider>;
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StandaloneProposal />
  </React.StrictMode>,
);
