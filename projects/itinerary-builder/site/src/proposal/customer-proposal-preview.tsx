import { useRef, useState } from "react";
import { BrandFonts } from "../brand/brand-fonts";
import { useBrandKit } from "../brand/brand-storage";
import { resolveBrandTheme } from "../brand/brand-theme";
import { CustomerPhotoViewer, customerPhotoKey } from "./customer-photo-viewer";
import { CustomerChrome, type AcceptState } from "./customer/customer-sections";
import { customerItinerary, money, type CustomerPicture, type CustomerVariant } from "./customer/customer-itinerary";
import { optionCopy } from "./customer/customer-copy";
import { tripDecision } from "./customer/customer-layout-parts";
import { DecisionBar } from "./customer/ready-to-go";
import { PrintPageBrand } from "./customer/customer-print-content";
import { customerOnlineUrl, customerPreviewLayout, type CustomerPreviewLayout } from "./customer-preview-layouts";
import type { PlannerProposal } from "./direction-model";
import { baliExampleStops, baliSampleStops, guideExample, guideExampleCoverAlternates, heritageExample, heritageExampleStops, journeyAtlasExamples, journeyPhotos, rajasthanExampleStops } from "./example-journey-atlas";
import { HeritageAtlas } from "./heritage-atlas";
import { JourneyBali } from "./journey-bali";
import { JourneyRajasthan } from "./journey-rajasthan";
import { TripGuide } from "./trip-guide";
import { isRouteFirst, isVariantF, useVariant } from "./variant";
import { useV4BSelection } from "./v4b/v4b-tier-switcher";
import { downloadCustomerPdf } from "./customer-pdf-download";
import type { CustomerFamilyView, CustomerProposalDocument, CustomerTierView } from "./v4b/contracts";
import "./customer/customer.css";
import "./customer/v4b-customer.css";
import "./customer/customer-a4.css";
import "./customer/price-breakdown.css";
import "./customer/customer-a4-f.css";
import "./customer/journey-preview.css";

const templates = {
  "trip-guide": { Component: TripGuide, variant: "guide", weight: 600 },
  "heritage-atlas": { Component: HeritageAtlas, variant: "heritage", weight: 500 },
  "journey-rajasthan": { Component: JourneyRajasthan, variant: "rajasthan", weight: 600 },
  "journey-bali": { Component: JourneyBali, variant: "bali", weight: 500 },
} satisfies Record<CustomerPreviewLayout, { Component: typeof TripGuide; variant: CustomerVariant; weight: 500 | 600 }>;

interface PreviewProps extends AcceptState {
  proposal: CustomerProposalDocument;
  complete: boolean;
  layout: CustomerPreviewLayout;
  onlineUrl?: string;
  showPdfControl?: boolean;
  coverOnly?: boolean;
  selectionInUrl?: boolean;
  previewWhatsApp?: boolean;
  acceptedTierId?: string;
  onAcceptOption?: (selection: CustomerAcceptance) => void;
}

export interface CustomerAcceptance {
  tier?: CustomerTierView;
  option?: string;
  lead: string;
  families: CustomerFamilyView[];
}

function replaceSelection(key: "tier" | "family", value: string) {
  const url = new URL(location.href);
  url.searchParams.set(key, value);
  history.replaceState(history.state, "", url);
}

export function CustomerProposalPreview({ proposal, complete, layout, onlineUrl = customerOnlineUrl(proposal.id), showPdfControl = true,
  coverOnly = false, selectionInUrl = true, previewWhatsApp, acceptedTierId, onAcceptOption, ...state }: PreviewProps) {
  const root = useRef<HTMLElement>(null);
  const b = useVariant() === "B";
  const journey = isRouteFirst() || proposal.itineraryPresentation === "route-first";
  const linkedSelection = journey && selectionInUrl && !coverOnly;
  const [linkedTier, setLinkedTier] = useV4BSelection("tier");
  const [tierId, setTierId] = useState(() => selectionInUrl ? new URLSearchParams(globalThis.location?.search).get("tier") ?? "" : "");
  const [familyId, setFamilyId] = useState(() => selectionInUrl ? new URLSearchParams(globalThis.location?.search).get("family") ?? undefined : undefined);
  const [announcement, setAnnouncement] = useState("");
  const accepted = state.accepted ?? proposal.decision?.status === "Accepted";
  const options = b ? proposal.tiers : undefined;
  const frozenTierId = acceptedTierId ?? (proposal.decision as (PlannerProposal["decision"] & { tierId?: string }))?.tierId;
  const selected = options?.find(({ id }) => id === (accepted ? frozenTierId : linkedSelection ? linkedTier : tierId))
    ?? options?.find(({ recommended }) => recommended) ?? options?.[0];
  const onTierSelect = (id: string) => {
    const next = options?.find((option) => option.id === id);
    if (accepted || !next || next.id === selected?.id) return;
    setTierId(next.id);
    if (linkedSelection) setLinkedTier(next.id);
    else if (selectionInUrl && !coverOnly) replaceSelection("tier", next.id);
    setAnnouncement(optionCopy.announce(next.name, next.priceBreakdown.status === "ready" ? money(next.quote.total) : undefined));
  };
  const onFamilySelect = (id: string) => {
    setFamilyId(id);
    if (selectionInUrl && !coverOnly) replaceSelection("family", id);
  };
  const savedKit = useBrandKit();
  const kit = proposal.brandKit ?? savedKit;
  const { variables } = resolveBrandTheme(kit);
  const canonical = customerPreviewLayout(layout);
  const { Component, variant, weight } = templates[canonical];
  const stops = proposal.id === heritageExample.id ? heritageExampleStops
    : proposal.id === guideExample.id && variant === "guide" ? guideExampleCoverAlternates
    : proposal.id === journeyAtlasExamples.rajasthan.id ? rajasthanExampleStops
    : proposal.id === journeyAtlasExamples.bali.id ? baliExampleStops
    : proposal.destination === "Bali, Indonesia" && proposal.days.length === 7 ? baliSampleStops : undefined;
  const selectedUrl = b && onlineUrl ? new URL(onlineUrl, location.href) : undefined;
  if (selectedUrl && options && options.length > 1 && selected) selectedUrl.searchParams.set("tier", selected.id);
  if (selectedUrl && familyId && proposal.families?.some(({ id }) => id === familyId)) selectedUrl.searchParams.set("family", familyId);
  const trip = customerItinerary(proposal, kit, complete, journeyPhotos, selectedUrl?.href ?? onlineUrl, variant,
    stops, b ? { tier: selected, familyId, locked: accepted, onTierSelect, onFamilySelect,
      previewWhatsApp: previewWhatsApp && !accepted && !state.expired } : undefined);
  const [viewer, setViewer] = useState<{ photos: CustomerPicture[]; key: string }>();
  const displayWeight = kit.fonts?.display?.weight ?? (kit.fonts?.display ? weight : 700);
  variables["--cx-templated-weight"] = String(displayWeight);
  const decision = { ...state, accepted,
    onAccept: b && onAcceptOption ? () => onAcceptOption({ tier: selected, option: trip.optionName, lead: trip.leadName, families: trip.families }) : state.onAccept };
  // V4 · F: the PDF control asks the PDF service for a server-rendered file (print dialog as the fallback).
  const f = b && isVariantF();
  const serverPdf = f ? (article: HTMLElement) => downloadCustomerPdf({ document: proposal, layout: canonical, brand: kit, complete,
    omitOnlineLink: onlineUrl === "" || undefined,
    optionId: selected?.id, familyId: familyId && proposal.families?.some(({ id }) => id === familyId) ? familyId : undefined }, article) : undefined;
  const document = <Component key={`${canonical}/${proposal.id}`} trip={trip} state={decision} coverOnly={coverOnly}
    open={(photos, selected) => { if (photos[selected]) setViewer({ photos, key: customerPhotoKey(photos[selected]) }); }} />;
  return <article className="cx-itinerary" data-customer-template={canonical} data-journey-preview={journey || undefined} data-theme="light" lang="en"
    data-logistics-options={(proposal.itineraryPresentation === "route-first" && trip.options.length > 1) || undefined}
    data-customer-variant={b ? "B" : undefined} data-version={b && isVariantF() ? "f" : undefined} data-option-name={trip.optionName}
    data-option-id={f ? selected?.id : undefined} data-family-id={f ? familyId : undefined}
    data-has-customer-chrome={showPdfControl || undefined} ref={root} style={variables}>
    <BrandFonts kit={kit} preloadWeight={weight} />
    {!coverOnly && <PrintPageBrand trip={trip} paper={variables["--cx-page"]} />}
    {!coverOnly && <a className="cx-skip cx-screen" href="#itinerary">Skip to day-by-day plan</a>}
    {showPdfControl
      ? <CustomerChrome key={`chrome/${canonical}/${proposal.id}`} trip={trip} root={root} state={decision} viewerOpen={Boolean(viewer)} serverPdf={serverPdf}>{document}</CustomerChrome>
      : document}
    {b && <p className="cx-visually-hidden cx-screen" role="status" aria-live="polite">{announcement}</p>}
    {b && !coverOnly && <DecisionBar key={proposal.id} trip={tripDecision(trip, decision)} root={root} hidden={Boolean(viewer)} />}
    {viewer && <CustomerPhotoViewer photos={viewer.photos} selected={viewer.key} wrap
      onSelect={(key) => setViewer(key ? { ...viewer, key } : undefined)} />}
  </article>;
}
