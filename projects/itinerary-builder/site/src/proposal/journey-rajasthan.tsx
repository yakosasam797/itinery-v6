import { Fragment } from "react";
import { CaptionedDayGallery, DayEntries, DayHeader, DayMediaExpander, DayMeta, DayPhotos, PendingDays, type OpenPictures } from "./customer/customer-days";
import type { CustomerDay } from "./customer/customer-itinerary";
import { ClosingSections, CoverGallery, CoverTitle, CustomerOptions, PrintContents, RouteCoverAction, RouteStops, type TemplateProps } from "./customer/customer-layout-parts";
import { BrandLogo, CoverAction, TripFacts } from "./customer/customer-sections";
import { PastGuestsStrip } from "./customer/past-guests";
import { copy } from "./customer/customer-copy";
import { isPdfRender, isVariantAL, isVariantC } from "./variant";
import "./journey-rajasthan.css";
import "./journey-rajasthan-c.css";

/** One day chapter of the Rajasthan journey atlas. V4 · H's day editor previews a day with this same component. */
export function RajasthanDay({ trip, day, open }: { trip: TemplateProps["trip"]; day: CustomerDay; open: OpenPictures }) {
  const gallery = day.pictures.length > 0 && !isPdfRender()
    && (isVariantAL() || trip.proposal.itineraryPresentation === "route-first");
  return <article id={`day-${day.number}`} className="cx-day cx-chapter">
        <div className="cx-chapter-rail">
          <span className="cx-day-number" aria-label={copy.day(day.number)}>{String(day.number).padStart(2, "0")}</span>
          <DayMeta day={day} withNumber={false} />
        </div>
        <div className="cx-chapter-story cx-stack">
          <DayHeader day={day} meta={false} />
          {day.description && <p>{day.description}</p>}
          <div className="cx-chapter-entries"><DayEntries day={day} variant="rajasthan" firstName={trip.firstName} /></div>
        </div>
        {(gallery || day.hasLead) && <div className={gallery && !day.hasLead ? "cx-chapter-photo cx-screen" : "cx-chapter-photo"}>
          {gallery && <div className="cx-screen cx-chapter-gallery">
            <CaptionedDayGallery day={day} open={open} autoAdvance={false} />
          </div>}
          {day.hasLead && <div className={gallery ? "cx-paper" : undefined}>
            <DayPhotos day={day} variant="rajasthan" open={open} part="lead" />
          </div>}
        </div>}
        <div className={gallery ? "cx-chapter-strip cx-stack cx-paper" : "cx-chapter-strip cx-stack"}>
          <DayPhotos day={day} variant="rajasthan" open={open} part="strip" />
          <DayMediaExpander day={day} variant="rajasthan" open={open} onlineUrl={trip.onlineUrl} />
        </div>
        </article>;
}

export function JourneyRajasthan({ trip, state, open, coverOnly }: TemplateProps) {
  const variant = "rajasthan";
  const c = isVariantC();
  const destination = <p className="cx-destination">{[trip.proposal.destinationLine ?? trip.proposal.destination, trip.days.length ? trip.days.length + (trip.days.length === 1 ? " day" : " days") : ""].filter(Boolean).join(" · ")}</p>;
  // V4 · C cover: title, intro, one row of trip facts, then the option choice with "See your trip", on the photos' 2:1 grid.
  const cover = c ? <section className="cx-cover cx-rajasthan-cover cx-rajasthan-c cx-bound cx-section">
      <div className="cx-rajasthan-title cx-stack">
        <BrandLogo trip={trip} />
        {destination}
        <CoverTitle title={trip.proposal.title} highlight={trip.proposal.coverHighlight} split />
      </div>
      {trip.proposal.intro && <p className="cx-lede cx-rajasthan-intro">{trip.proposal.intro}</p>}
      <div className="cx-rajasthan-key"><TripFacts trip={trip} /></div>
      <div className="cx-rajasthan-choose">
        <CustomerOptions trip={trip} cover detailed />
        <CoverAction />
      </div>
      <CoverGallery trip={trip} variant={variant} open={open} />
    </section> : <section className="cx-cover cx-rajasthan-cover cx-bound cx-section">
      <div className="cx-rajasthan-title cx-stack">
        <BrandLogo trip={trip} />
        <p className="cx-destination">{[trip.proposal.destinationLine ?? trip.proposal.destination, trip.days.length ? trip.days.length + (trip.days.length === 1 ? " day" : " days") : ""].filter(Boolean).join(" · ")}</p>
        <CoverTitle title={trip.proposal.title} highlight={trip.proposal.coverHighlight} split />
        <RouteCoverAction trip={trip} />
      </div>
      {(!trip.selection || trip.proposal.intro) && <div className="cx-rajasthan-lede">
        {trip.proposal.intro && <p className="cx-lede">{trip.proposal.intro}</p>}
      </div>}
      <div className="cx-rajasthan-facts"><TripFacts trip={trip} coverDates /><CustomerOptions trip={trip} cover /></div>
      <CoverGallery trip={trip} variant={variant} open={open} />
    </section>;
  if (coverOnly) return cover;
  return <>{cover}
    <div className="cx-route-pages">
      <RouteStops trip={trip} variant={variant} />
      {!c && <PastGuestsStrip guests={trip.guests} open={open} />}
      <div className="cx-bound"><PrintContents trip={trip} title={`${trip.days.length} days at a glance`} /></div>
    </div>
    <section id="itinerary" tabIndex={-1} className="cx-bound cx-section cx-rajasthan-days">
      {trip.days.length === 0 && <><h2>{copy.days[variant]}</h2><p>{copy.noDays(trip.firstName)}</p></>}
      {trip.dayRows.map(({ day, pendingDays }) => {
        const article = pendingDays ? <PendingDays days={pendingDays} /> : <RajasthanDay trip={trip} day={day} open={open} />;
        return day.number === 1 ? <div className="cx-day-opening" key={day.id}>
          <h2>{copy.days[variant]}</h2>{article}
        </div> : <Fragment key={day.id}>{article}</Fragment>;
      })}
    </section>
    <ClosingSections trip={trip} state={state} afterLogistics={c && <PastGuestsStrip guests={trip.guests} open={open} />} />
  </>;
}
