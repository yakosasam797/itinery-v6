import React from "react";
import { createRoot } from "react-dom/client";
import { Button, EmptyState } from "@paryatech/ui";
import legacyStyles from "../../../src/styles.css?inline";
import "./proposal.css";
import "./versions.css";
import { ProposalWorkspace } from "./workspace";
import { isPdfRender, isRound4Version, isRouteFirst } from "./variant";
import "@paryatech/ui/fonts.css";
import "@paryatech/ui/styles.css";
// The imported reset has selectors such as `.pt-theme button { font: inherit }`.
// Put it below the public DS in V3 so it cannot restyle the canonical shell.
// Keep V2's cascade intact as the historical comparison.
const legacyStyle = document.createElement("style");
const params = new URLSearchParams(location.search);
const version = params.get("version") || "";
const round4 = isRound4Version(version);
const canonicalShell = version === "l" || round4;
// V4 mixes legacy proposal overlays and public DS forms. The two libraries
// share these class names, but only the legacy elements use the old wrappers.
const scopedLegacyStyles = round4
  ? legacyStyles
    .replace(/\.pt-modal(?:--(?:md|lg))?(?=[\s{])/g, "$&[data-theme]")
    .replace(/\.pt-(?:radio|checkbox|switch)(?=\s*\{|\[)/g, "button$&")
    .replace(/\.pt-form-footer(?:--sticky)?(?=[\s,{])/g, "footer$&")
  : legacyStyles;
legacyStyle.textContent = canonicalShell ? `@layer itinerary-legacy { ${scopedLegacyStyles} }` : scopedLegacyStyles;
document.head.prepend(legacyStyle);
// V4 · F: the PDF render route prints only the customer document, without the workspace (see pdf-render.tsx).
if (isPdfRender()) {
  void import("./pdf-render").then(({ renderPdfDocument }) => renderPdfDocument(document.getElementById("root")!)).catch(() => {
    document.documentElement.dataset.pdfReady = "error";
  });
} else {
  const root = createRoot(document.getElementById("root")!);
  const render = (draftSnapshot?: string | null) => root.render(
    <React.StrictMode>
      <ProposalWorkspace draftSnapshot={draftSnapshot} />
    </React.StrictMode>,
  );
  if (isRouteFirst(params) && !params.has("share") && !params.has("examplePreview")) {
    const openDraft = async () => {
      root.render(<p role="status">Opening proposal.</p>);
      try {
        const [{ readRouteFirstDraft }, { routeFirstStorageKey }] = await Promise.all([
          import("./route-first/draft-storage"), import("./route-first/handoff"),
        ]);
        const raw = await readRouteFirstDraft(routeFirstStorageKey());
        if (params.has("proposal") && !params.has("customerPreview")) {
          const { acceptRouteFirstHandoff } = await import("./route-first/model");
          render(await acceptRouteFirstHandoff(params.get("proposal"), raw));
        } else render(raw);
      } catch {
        root.render(<EmptyState variant="error" title="Couldn’t open this proposal" description="The browser couldn’t load the saved draft."
          action={<Button variant="primary" onClick={() => void openDraft()}>Retry</Button>} />);
      }
    };
    void openDraft();
  } else render();
}
