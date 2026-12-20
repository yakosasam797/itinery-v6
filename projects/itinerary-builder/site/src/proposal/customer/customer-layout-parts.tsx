import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, IconButton } from "@paryatech/ui";
import { brandAsset } from "../../brand/example-brand-kit";
import { dayRange, Picture, type OpenPictures } from "./customer-days";
import { highlightRange } from "./cover-content";
import { copy, optionCopy } from "./customer-copy";
import type { CustomerItinerary, CustomerPicture, CustomerVariant } from "./customer-itinerary";
import { CoverAction, CustomerFooter, PlannerCard, PriceCard, TermsBlock, TripFacts, type AcceptState } from "./customer-sections";
import { PriceBreakdown } from "./price-breakdown-view";
import { PrintOption, PrintReady, PrintSignoff } from "./customer-print-content";
import { TierSwitcher } from "./tier-switcher";
import { StaysList } from "./stays-list";
import { TransportList } from "./transport-list";
import { PaymentPlan } from "./payment-plan";
import { TierCompare } from "./tier-compare";
import { ReadyToGo, type TripDecisionProps } from "./ready-to-go";
import { RouteJourney } from "./route-journey";
import { isRouteFirst, isPdfRender, isVariantC, isVariantJ } from "../variant";
import { CompareInline, isCompareInline } from "./compare-inline";
import { CompareColumns, isCompareColumns } from "./compare-columns";

export type TemplateProps = {
  trip: CustomerItinerary;
  state: AcceptState;
  open: OpenPictures;
  coverOnly?: boolean;
};

export function CoverTitle({ title, highlight, split = false }: { title: string; highlight?: string; split?: boolean }) {
  const index = split ? title.indexOf(", ") : -1;
  const range = highlightRange(title, highlight ?? (index >= 0 ? title.slice(index + 2) : undefined));
  // paryatech-ignore-next-line no-raw-heading -- Customer editorial covers need one semantic H1 and their own brand typography.
  return <h1>{range ? <>{title.slice(0, range.start)}<span>{title.slice(range.start, range.end)}</span>{title.slice(range.end)}</> : title}</h1>;
}

const coverWidths = new Map([
  [brandAsset("proposal-media/coast.jpg"), 1100],
  [brandAsset("proposal-media/rajasthan/hawa-mahal.jpg"), 960],
  [brandAsset("proposal-media/rajasthan/amber.jpg"), 960],
  [brandAsset("proposal-media/journey/bapu.jpg"), 1100],
  [brandAsset("proposal-media/journey/aravalli.jpg"), 1100],
  [brandAsset("proposal-media/journey/jatiluwih.jpg"), 960],
]);

function CoverPicture({ photos, index, open, fullBleed = false }: {
  photos: CustomerPicture[]; index: number; open?: OpenPictures; fullBleed?: boolean;
}) {
  const src = photos[index].src;
  const width = coverWidths.get(src);
  const stem = src.slice(0, -4);
  const sizes = fullBleed ? "100vw" : "(max-width: 600px) 100vw, 60vw";
  return <Picture photos={photos} index={index} open={open} eager
    srcSet={width ? `${stem}-640.webp 640w, ${stem}-${width}.webp ${width}w` : undefined}
    sizes={width ? sizes : undefined} />;
}

export function CoverGallery({ trip, variant, open }: Pick<TemplateProps, "trip" | "open"> & { variant: CustomerVariant }) {
  const [selected, setSelected] = useState(0);
  const photos = trip.coverPhotos;
  if (!photos.length) return null;
  const shown = Math.min(selected, photos.length - 1);
  if (variant === "heritage") return <figure className="cx-heritage-cover-image">
    <CoverPicture photos={photos} index={0} open={open} />
    <figcaption className="cx-meta">{photos[0].caption}</figcaption>
  </figure>;
  if (variant === "rajasthan") return <div className="cx-triptych" data-photo-count={Math.min(3, photos.length)}>
    {photos.slice(0, 3).map(({ src }, index) => <figure key={src}>
      {index === 0 ? <CoverPicture photos={photos} index={index} open={open} />
        : <Picture photos={photos} index={index} open={open} />}
    </figure>)}
  </div>;
  if (variant === "bali") return <div className="cx-bali-cover-image"><CoverPicture photos={photos} index={0} fullBleed /></div>;
  return <div className="cx-guide-gallery">
    <figure className="cx-guide-cover-image"
      onTouchStart={(event) => { event.currentTarget.dataset.touchX = String(event.touches[0].clientX); }}
      onTouchEnd={(event) => {
        const origin = Number(event.currentTarget.dataset.touchX);
        const travel = event.changedTouches[0].clientX - origin;
        if (Math.abs(travel) > 45) setSelected((index) => (index + (travel < 0 ? 1 : -1) + photos.length) % photos.length);
      }}>
      <CoverPicture photos={photos} index={shown} open={open} />
    </figure>
    {photos.length > 1 && <div className="cx-cover-switcher cx-screen" aria-label="Cover photos">
      {photos.map((photo, index) => <button type="button" key={photo.src} aria-pressed={shown === index}
        aria-label={`Show ${photo.caption}`} onClick={() => setSelected(index)}>
        {shown !== index && <img src={photo.src} alt="" loading="lazy" />}<span aria-hidden="true" /></button>)}
    </div>}
  </div>;
}

export function RouteStops({ trip, variant }: { trip: CustomerItinerary; variant: CustomerVariant }) {
  const variantB = Boolean(trip.selection);
  const guideOrBali = variant === "guide" || variant === "bali";
  const places = guideOrBali && !variantB
    ? trip.places.filter(({ nights }) => nights > 0) : trip.places;
  const single = variantB && places.length === 1;
  const sparseRoute = variant === "guide" ? places.some(({ nights }) => !nights)
    : variant === "bali" && places.every(({ nights, picture }) => !nights && !picture);
  const compact = single || (variantB && sparseRoute);
  const title = variantB && variant === "guide" ? copy.places.rajasthan : copy.places[variant];
  if (!places.length) return null;
  if (isVariantC() && variant !== "heritage" && places.length > 1) return <RouteJourney trip={trip} variant={variant} title={title} />;
  return <section className="cx-places" aria-label={title}>
    <div className="cx-bound">
      <h2>{title}</h2>
      {variant === "heritage" && !single && trip.route && <p className={isRouteFirst() ? "cx-paper" : undefined}>{trip.route.replace(" → ", " to ")}</p>}
      <ol className="cx-stops" data-single={single || undefined} data-compact={compact || undefined}>
        {places.map(({ name, nights, day, dayCount, picture }, index) => <li key={name}>
          <a href={`#day-${day}`}>
            {variant !== "guide" && picture && <span className="cx-stop-photo"><Picture photos={[picture]} index={0} decorative /></span>}
            {variantB && (variant !== "guide" || compact || !nights) && !picture && <span className="cx-stop-photo" aria-hidden="true">
              <span className="cx-stop-art"><Icon name="map-pin" size="lg" /></span>
            </span>}
            {!variantB && variant === "heritage" && !picture && <span className="cx-stop-photo cx-stop-placeholder" aria-hidden="true">{name}</span>}
            {!compact && variant === "bali" && <span className="cx-bali-stop-marker" aria-hidden="true">
              {index < places.length - 1 && <svg viewBox="0 0 100 12" preserveAspectRatio="none">
                <path d="M0 10 Q50 -6 100 10" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>}
            </span>}
            {!single && (variant === "heritage" || variant === "rajasthan") && <span className="cx-stop-number">{String(index + 1).padStart(2, "0")}</span>}
            <strong>{name}</strong>
            <span className="cx-stop-nights">{nights ? `${nights} ${nights === 1 ? "night" : "nights"}`
              : isVariantJ() && index > 0 && index === places.length - 1 ? "Trip ends"
              : variantB && dayCount ? `${dayCount} ${dayCount === 1 ? "day" : "days"}` : "Passing through"}</span>
          </a>
        </li>)}
      </ol>
    </div>
  </section>;
}

export function PrintContents({ trip, title }: { trip: CustomerItinerary; title: string }) {
  return trip.days.length > 0 ? <section className="cx-paper cx-print-contents">
    <h2>{title}</h2>
    <ol>{trip.dayRows.map(({ day, pendingDays }) => <li key={day.id}><strong>{dayRange(day, pendingDays)}</strong>
      {pendingDays ? " · Details coming soon"
        : day.storyOnly ? [day.location, day.title].filter(Boolean).map((value) => ` · ${value}`).join("") : ` · ${day.location} · ${day.title}`}
    </li>)}</ol>
  </section> : null;
}

export function CustomerOptions({ trip, cover, detailed, logistics }: { trip: CustomerItinerary; cover?: boolean; detailed?: boolean; logistics?: boolean }) {
  const selected = trip.selection?.tier;
  const scoped = trip.proposal.itineraryPresentation === "route-first";
  const journey = isRouteFirst() || scoped;
  if (!selected || !trip.selection || trip.options.length < 2) return null;
  if (scoped && !logistics) return cover ? <PrintOption name={selected.name} count={trip.options.length} /> : null;
  return <div className={cover ? "cx-b-cover-options" : undefined}>
    <TierSwitcher options={trip.options.map(({ id, name, note, recommended, quote, priceBreakdown }) => ({
      id, name, note, recommended, total: priceBreakdown.status === "ready" ? quote.total : undefined,
    }))} selectedId={selected.id} onSelect={trip.selection.onTierSelect} locked={trip.selection.locked}
      detailed={detailed && !journey} compact={journey} showNote={!journey}
      label={logistics ? "Accommodation and transport options" : undefined} />
    {cover && <PrintOption name={selected.name} count={trip.options.length} />}
  </div>;
}

export function tripDecision(trip: CustomerItinerary, state: AcceptState): TripDecisionProps {
  return { ...state, title: trip.proposal.title, option: trip.optionName, total: trip.total, whatsapp: trip.whatsapp,
    whatsappChanges: trip.whatsappChanges, planner: trip.firstName, lead: trip.leadName || "Your lead traveller",
    families: trip.families.length, acceptedDate: trip.acceptedDate };
}

function OptionAtAGlance({ trip }: { trip: CustomerItinerary }) {
  if (!trip.optionName) return <aside className="cx-b-glance"><TripFacts trip={trip} /></aside>;
  return <aside className="cx-b-glance" aria-label={optionCopy.glance}>
    <p className="cx-b-when">{optionCopy.glance}</p>
    <strong>{trip.optionName}</strong>
    {trip.selection?.tier?.note && <p>{trip.selection.tier.note}</p>}
    {trip.logistics?.stays.length ? <ul>
      {trip.logistics.stays.map((stay) => <li key={stay.id}>{[stay.location, [stay.title, stay.roomType].filter(Boolean).join(" · ")].filter(Boolean).join(" · ")}</li>)}
    </ul> : null}
    <a className="cx-screen" href="#compare-options">{optionCopy.compare}<Icon name="arrow-down" size="sm" /></a>
  </aside>;
}

export function ClosingSections({ trip, state, selectedDay, afterLogistics }: Pick<TemplateProps, "trip" | "state"> & {
  selectedDay?: number; /** V4 · C: shown after the stays and transport sections, before the price. */ afterLogistics?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [comparing, setComparing] = useState(false);
  const scoped = trip.proposal.itineraryPresentation === "route-first";
  const journey = isRouteFirst() || scoped;
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = trip.proposal.priceBreakdown?.status === "pending";
  const hasBreakdown = Boolean(trip.proposal.priceBreakdown) && (pending || Boolean(trip.total));
  const hasArrangements = trip.options.some(({ stays, transport }) => stays.length > 0 || transport.some(({ type }) => type !== "Flight"));
  const hasComparison = Boolean(trip.selection?.tier && trip.options.length > 1 && (!scoped || hasArrangements));
  const comparisonVisible = journey ? comparing : expanded;
  useEffect(() => {
    let frame = 0;
    const open = () => {
      const target = location.hash;
      if (journey && hasComparison && target === "#compare-options") setComparing(true);
      else if (hasBreakdown && (target === "#price-breakdown" || (!journey && hasComparison && target === "#compare-options"))) setExpanded(true);
      else return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => document.getElementById(target.slice(1))?.scrollIntoView());
    };
    open();
    addEventListener("hashchange", open);
    return () => { removeEventListener("hashchange", open); cancelAnimationFrame(frame); };
  }, [hasBreakdown, hasComparison, journey]);
  const disclosure = hasBreakdown ? <>
    <button className="cx-breakdown-trigger cx-screen" ref={trigger} type="button" aria-expanded={expanded}
      aria-controls="price-breakdown" onClick={() => setExpanded(!expanded)}>
      {expanded ? copy.breakdown.close : pending ? copy.breakdown.pendingOpen : journey ? "Price breakdown" : copy.breakdown.open}
      <Icon name={expanded ? "chevron-up" : "chevron-down"} />
    </button>
    {!pending && !trip.selection && <p className="cx-paper cx-breakdown-print-pointer">Full price breakdown on the next page.</p>}
  </> : undefined;
  const breakdown = hasBreakdown && <PriceBreakdown trip={trip} expanded={expanded}
    onClose={() => { setExpanded(false); trigger.current?.focus(); }} />;
  if (trip.selection) {
    const { tier, familyId, onTierSelect, locked, onFamilySelect } = trip.selection;
    const comparison = tier && hasComparison ? { tiers: trip.options, selected: tier, families: trip.families, familyId,
      planner: trip.firstName, onlineUrl: trip.onlineUrl, onSelect: onTierSelect, locked } : undefined;
    // V4 · D exploration A (compare=a, the default): the options side by side in both sections.
    const compareLogistics = !scoped && (!journey || isPdfRender()) && isCompareColumns(trip);
    const logistics = compareLogistics ? <CompareColumns trip={trip} selectedDay={selectedDay} /> : <>
      <StaysList stays={trip.logistics?.stays ?? []} familyCount={trip.families.length} selectedDay={selectedDay} />
      <TransportList moves={trip.logistics?.transport ?? []} selectedDay={selectedDay} scoped={scoped} />
    </>;
    const compareLink = journey && hasComparison && <a className="cx-screen cx-journey-compare" href="#compare-options"
      aria-expanded={comparisonVisible} aria-controls="compare-options"
      onClick={() => setComparing(true)}>{optionCopy.compare}<Icon name="arrow-down" size="sm" /></a>;
    const compareTable = comparison && <div className="cx-bound cx-screen" hidden={!comparisonVisible}>
      <TierCompare {...comparison} showNotes={journey && !scoped} logisticsOnly={scoped} />
    </div>;
    return <div className="cx-b-closing">
      {scoped && hasComparison && <div className="cx-bound cx-section cx-logistics-options cx-screen">
        <CustomerOptions trip={trip} logistics />
        {compareLink}
      </div>}
      {scoped && compareTable}
      {/* V4 · D exploration B: inline option differences and a compare Sheet around the C cards. */}
      {!journey && isCompareInline() ? <CompareInline trip={trip}>{logistics}</CompareInline> : logistics}
      {afterLogistics}
      <div className="cx-b-checkout cx-bound cx-section">
        <PriceCard trip={trip} state={state} options={!scoped && <CustomerOptions trip={trip} />} disclosure={<>
          {disclosure}
          {!scoped && compareLink}
        </>} />
        {!journey && (trip.optionName || trip.total) && <OptionAtAGlance trip={trip} />}
      </div>
      {breakdown}
      {!scoped && compareTable}
      <PaymentPlan plan={trip.payments} planner={trip.firstName} familyId={familyId} onSelect={onFamilySelect} acceptedDate={trip.acceptedDate}
        split={{ families: trip.families, shares: trip.familyPrices?.familyShares, lead: trip.leadName }} />
      <div className="cx-b-terms cx-bound cx-section"><TermsBlock trip={trip} /></div>
      {/* V4 · F PDF: only the chosen option is printed, so the paper comparison table stays out. */}
      {!scoped && comparison && !isPdfRender() && <TierCompare {...comparison} paper />}
      <div className="cx-b-ready-wrap"><ReadyToGo trip={tripDecision(trip, state)} /></div>
      <div className="cx-closing cx-bound cx-screen">
        <PlannerCard trip={trip} />
        <CustomerFooter trip={trip} />
      </div>
      <PrintReady trip={trip} accepted={state.accepted} expired={state.expired} />
      <PrintSignoff trip={trip} />
    </div>;
  }
  return <>
    <div className="cx-closing-sections">
      <div className="cx-checkout cx-bound cx-section">
        <PriceCard trip={trip} state={state} disclosure={disclosure} />
        {pending && breakdown}
        <TermsBlock trip={trip} />
      </div>
      {!pending && breakdown}
      <div className="cx-closing cx-bound cx-screen">
        <PlannerCard trip={trip} />
        <CustomerFooter trip={trip} />
      </div>
      {(!hasBreakdown || pending) && <PrintSignoff trip={trip} />}
    </div>
  </>;
}

export function RailArrow({ direction, onClick, disabled }: { direction: "left" | "right"; onClick: () => void; disabled: boolean }) {
  return <IconButton className="cx-control" variant="outline" icon={direction === "left" ? "chevron-left" : "chevron-right"}
    label={direction === "left" ? "Previous day" : "Next day"} onClick={onClick} disabled={disabled} />;
}

export function RouteCoverAction({ trip }: Pick<TemplateProps, "trip">) {
  return <><p className="cx-mobile-dates">{trip.dates}</p><CoverAction /></>;
}
