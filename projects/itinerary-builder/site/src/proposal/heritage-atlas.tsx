import { DayEntries, DayGallery, DayHeader, DayMediaExpander, DayPhotos, PendingDays, type OpenPictures } from "./customer/customer-days";
import type { CustomerDay } from "./customer/customer-itinerary";
import { isVariantD } from "./variant";
import { ClosingSections, CoverGallery, CoverTitle, CustomerOptions, RouteCoverAction, RouteStops, type TemplateProps } from "./customer/customer-layout-parts";
import { BrandLogo, TripFacts } from "./customer/customer-sections";
import { copy } from "./customer/customer-copy";
import "./heritage-atlas.css";

/** One day of the Heritage atlas ledger. V4 · H's day editor previews a day with this same component. */
export function HeritageDay({ trip, day, open }: { trip: TemplateProps["trip"]; day: CustomerDay; open: OpenPictures }) {
  return <article id={`day-${day.number}`} className="cx-day cx-ledger-row">
        <div className="cx-ledger-count">
          <p className="cx-ledger-day-label">Day <span className="cx-day-number">{String(day.number).padStart(2, "0")}</span></p>
          <p className="cx-ledger-date">{day.date}</p><p>{day.location}</p>
        </div>
        <div className="cx-ledger-story">
          <div className="cx-ledger-intro cx-stack">
            <DayHeader day={day} meta={false} />
            {day.description && <p>{day.description}</p>}
          </div>
          <div className="cx-ledger-entries cx-stack">
            <DayEntries day={day} variant="heritage" firstName={trip.firstName} />
          </div>
        </div>
        <div className="cx-ledger-media">
          {isVariantD() ? <div className="cx-ledger-photos cx-stack"><DayGallery day={day} open={open} onlineUrl={trip.onlineUrl} /></div> : <>
          <div className="cx-ledger-photos cx-stack"><DayPhotos day={day} variant="heritage" open={open} /></div>
          <div className="cx-ledger-extra"><DayMediaExpander day={day} variant="heritage" open={open} onlineUrl={trip.onlineUrl} /></div></>}
        </div>
      </article>;
}

export function HeritageAtlas({ trip, state, open, coverOnly }: TemplateProps) {
  const variant = "heritage";
  const cover = <section className="cx-cover cx-heritage-cover cx-bound cx-section">
      <div className="cx-heritage-title cx-stack">
        <BrandLogo trip={trip} />
        <p className="cx-destination">{trip.proposal.destinationLine ?? trip.proposal.destination}</p>
        <CoverTitle title={trip.proposal.title} highlight={trip.proposal.coverHighlight} split />
        {trip.proposal.intro && <p className="cx-lede">{trip.proposal.intro}</p>}
        <div className="cx-heritage-early"><RouteCoverAction trip={trip} /></div>
        <TripFacts trip={trip} coverDates />
        <CustomerOptions trip={trip} cover />
      </div>
      <CoverGallery trip={trip} variant={variant} open={open} />
    </section>;
  if (coverOnly) return cover;
  return <>{cover}
    <RouteStops trip={trip} variant={variant} />
    <section id="itinerary" tabIndex={-1} className="cx-bound cx-section cx-ledger">
      <h2>{copy.days[variant]}</h2>
      {trip.days.length === 0 && <p>{copy.noDays(trip.firstName)}</p>}
      {trip.dayRows.map(({ day, pendingDays }) => pendingDays ? <PendingDays key={day.id} days={pendingDays} />
        : <HeritageDay key={day.id} trip={trip} day={day} open={open} />)}
    </section>
    <ClosingSections trip={trip} state={state} />
  </>;
}
