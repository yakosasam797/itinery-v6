import { Button, EmptyState, Menu, TextLink, Toaster } from "@paryatech/ui";
import { proposalSupply } from "./v4e/edge-cases";
import { useEffect, useMemo, useState } from "react";
import { useSupply } from "../supply";
import { customerDocument, loadOperations, operations, proposalForSavedVersion, quoteFor } from "./l-model";
import { activateV4Rates, reconcileV4Rates } from "./v4-rate-quotes";
import { CustomerDecisionPreview } from "./customer-decision-preview";
import { customerOnlineUrl, customerPreviewLayout, customerPreviewLayouts } from "./customer-preview-layouts";
import { customerTemplateExamples } from "./example-journey-atlas";
import { JourneyCustomerPreviewCanvas, StaffPreviewCanvas } from "./staff-preview-canvas";
import { withExampleOptions } from "./customer/example-options";
import { isRouteFirst, isStaffClientPreview, isVariantAG, isVariantB, isVariantC, useVariant, VariantContext, isVariantD, isVariantP, isVariantR, isVariantS } from "./variant";
import { CompareModeSwitch } from "./customer/compare-mode";
import { ExampleBrandSwitch, useExampleBrandMenuItems, usePhoneViewport } from "../brand/brand-switch";
import { exampleContentNote, staffPreviewDocument } from "./v4-preview-document";

const currentProposal = { value: "proposal", label: "This proposal" };
const exampleProposals = customerPreviewLayouts.map(({ value, label }) => ({
  value, label: value === "trip-guide" ? `${label} · Bali` : value === "heritage-atlas" ? `${label} · Rajasthan` : label,
}));

export default function CustomerPreviewRoute({ draftSnapshot }: { draftSnapshot?: string | null } = {}) {
  const [url] = useState(() => new URL(location.href));
  const b = isVariantB(url.searchParams);
  return <VariantContext.Provider value={b ? "B" : "A"}>
    <CustomerPreviewPage url={url} draftSnapshot={draftSnapshot} />
    {b && <Toaster />}
  </VariantContext.Provider>;
}

function CustomerPreviewPage({ url, draftSnapshot }: { url: URL; draftSnapshot?: string | null }) {
  const example = url.searchParams.get("examplePreview");
  const layout = customerPreviewLayout(example ?? url.searchParams.get("previewLayout"), url.searchParams.get("trip"));
  const back = new URL(url);
  back.searchParams.delete("customerPreview");
  back.searchParams.delete("examplePreview");
  back.searchParams.delete("staff");
  back.searchParams.set("section", "Preview");
  back.hash = "";
  if (example !== null) {
    const base = customerTemplateExamples[layout];
    const proposal = isVariantB(url.searchParams) ? withExampleOptions(base) : base;
    return <main className="cx-public"><CustomerDecisionPreview proposal={proposal} layout={layout} onlineUrl={customerOnlineUrl(layout, url.href)} complete /></main>;
  }
  return <DraftPreview url={url} backHref={back.href} draftSnapshot={draftSnapshot} />;
}

function DraftPreview({ url, backHref, draftSnapshot }: { url: URL; backHref: string; draftSnapshot?: string | null }) {
  const b = useVariant() === "B";
  const staff = isStaffClientPreview(url.searchParams);
  const journey = isRouteFirst(url.searchParams);
  const recordPreview = isVariantS(url.searchParams) && url.searchParams.get("section") === "Preview";
  useEffect(() => {
    if (!staff || !url.hash) return;
    const frame = requestAnimationFrame(() => {
      window.document.getElementById(url.hash.slice(1))?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [staff, url]);
  const [source, setSource] = useState("proposal");
  const storedSupply = useSupply();
  const supply = useMemo(() => proposalSupply(storedSupply), [storedSupply]);
  const [loaded] = useState(() => loadOperations(supply, draftSnapshot));
  const record = loaded.records.find(({ id }) => id === url.searchParams.get("proposal"));
  const revision = isVariantS(url.searchParams) ? url.searchParams.get("revision") : null;
  const selected = record && revision ? operations(record).versions.find(({ id }) => id === revision) : undefined;
  const draft = record && (!revision || selected?.commercial?.proposal) ? proposalForSavedVersion(record, selected) : undefined;
  const proposal = draft && activateV4Rates(isVariantP(url.searchParams) ? draft : reconcileV4Rates(draft, supply, draft.updated), supply);
  const exampleLayout = source === "proposal" ? undefined : customerPreviewLayout(source);
  const layout = exampleLayout ?? customerPreviewLayout(url.searchParams.get("previewLayout") ?? proposal?.customerLayout, url.searchParams.get("trip"));
  // The staff example picker mirrors the builder's sample fallback. Record previews show the actual draft.
  const shown = staff && (!recordPreview || journey) && !exampleLayout && proposal ? staffPreviewDocument({ proposal: customerDocument(proposal, layout), source: proposal,
    layout, complete: quoteFor(proposal).complete }) : undefined;
  const document = exampleLayout ? withExampleOptions(customerTemplateExamples[exampleLayout])
    : shown ? (shown.example && b ? withExampleOptions(shown.document) : shown.document)
    : proposal && customerDocument(proposal, layout);
  const complete = Boolean(exampleLayout || (shown ? shown.complete : proposal && quoteFor(proposal).complete));
  const back = <TextLink href={backHref}>Back to proposal preview</TextLink>;
  // V4 · C demo: the sample agency switch sits beside "Preview content"; on phones it moves into that menu.
  const brandSwitch = staff && isVariantC(url.searchParams);
  const phone = usePhoneViewport();
  const brandMenuItems = useExampleBrandMenuItems();
  const sourceLabel = exampleProposals.find(({ value }) => value === source)?.label ?? currentProposal.label;
  const picker = <Menu aria-label="Preview content" align="end"
    trigger={<Button size="sm" trailingIcon="chevron-down" aria-label={`Preview content: ${sourceLabel}`}>{sourceLabel}</Button>}
    items={[
      { type: "radio-group", id: "current-proposal", value: source, onValueChange: setSource, items: [currentProposal] },
      { type: "separator", id: "preview-divider" },
      { type: "radio-group", id: "preview-examples", label: "Example proposals", value: source, onValueChange: setSource, items: exampleProposals },
      ...(brandSwitch && phone ? brandMenuItems : []),
    ]} />;
  const compareSwitch = staff && isVariantD(url.searchParams) && !phone ? <CompareModeSwitch className="example-brand-switch--toolbar" /> : null;
  const toolbarPicker = brandSwitch ? <>{picker}<ExampleBrandSwitch className="example-brand-switch--toolbar" />{compareSwitch}</> : picker;

  const note = staff && shown?.example ? <p className="v4-preview-example"><span>{exampleContentNote}</span></p> : null;
  const content = document ? <>{note}<CustomerDecisionPreview key={source} proposal={document} complete={complete} layout={layout}
    onlineUrl={exampleLayout ? customerOnlineUrl(exampleLayout) : isVariantR(url.searchParams) && (!staff || recordPreview) ? "" : undefined}
    previewOnly selectionInUrl={!exampleLayout && !shown?.example} /></>
    : <EmptyState title="Proposal unavailable" description="Open the proposal in the browser where it was saved." />;

  if (b && !staff) return <main className="cx-public">{content}</main>;
  if (journey && staff && isVariantAG(url.searchParams)) {
    return <JourneyCustomerPreviewCanvas backHref={backHref}>{content}</JourneyCustomerPreviewCanvas>;
  }
  if (journey) return <main className="customer-preview-full">
    <header>{back}</header>
    <div className="cx-public">{content}</div>
  </main>;

  return <main className="customer-preview-full">
    {!b && <header>{back}</header>}
    <StaffPreviewCanvas clientToolbar={staff ? { back, picker: recordPreview ? undefined : toolbarPicker } : undefined}
      defaultDevice={recordPreview && phone ? "mobile" : "desktop"}>{content}</StaffPreviewCanvas>
  </main>;
}
