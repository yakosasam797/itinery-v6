import { Fragment, useEffect, useRef, useState } from "react";
import { Button } from "@paryatech/ui";
import { DayEntries, DayHeader, DayMediaExpander, DayPhotos, dayRange, PendingDays, type OpenPictures } from "./customer/customer-days";
import { ClosingSections, CoverGallery, CoverTitle, CustomerOptions, PrintContents, RouteStops, type TemplateProps } from "./customer/customer-layout-parts";
import { BrandLogo, CoverAction, TripFacts } from "./customer/customer-sections";
import { copy } from "./customer/customer-copy";
import { money, type CustomerDay } from "./customer/customer-itinerary";
import "./trip-guide.css";

/** One day of the Trip guide. V4 · H's day editor previews a day with this same component. */
export function TripGuideDay({ trip, day, open, filtered }: { trip: TemplateProps["trip"]; day: CustomerDay; open: OpenPictures; filtered?: boolean }) {
  const variant = "guide";
  return <article id={`day-${day.number}`} className="cx-day cx-guide-day cx-stack" data-filtered={filtered || undefined}>
    <DayHeader day={day} />
    <div className="cx-guide-day-content">
      {day.pictures.length > 0 && <div className="cx-guide-day-photos cx-stack"><DayPhotos day={day} variant={variant} open={open} /></div>}
      <div className="cx-guide-day-copy cx-stack">
        {day.description && <p>{day.description}</p>}
        <DayEntries day={day} variant={variant} firstName={trip.firstName} />
      </div>
    </div>
    <DayMediaExpander day={day} variant={variant} open={open} onlineUrl={trip.onlineUrl} />
  </article>;
}

export function TripGuide({ trip, state, open, coverOnly }: TemplateProps) {
  const variant = "guide";
  const [selected, setSelected] = useState(0);
  const [visibleDay, setVisibleDay] = useState(0);
  const canFilter = !trip.selection || trip.dayRows.some(({ pendingDays }) => !pendingDays);
  const days = useRef<HTMLDivElement>(null);
  const scrollToDay = useRef<number | null>(null);
  useEffect(() => {
    if (scrollToDay.current !== null) {
      const element = scrollToDay.current ? days.current?.querySelector(`#day-${scrollToDay.current}`) : days.current;
      element?.scrollIntoView({ block: "start" });
      scrollToDay.current = null;
    }
    if (selected || !days.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      const match = entries.find(({ isIntersecting }) => isIntersecting);
      if (match) setVisibleDay(Number(match.target.id.slice(4)));
    }, { rootMargin: "-20% 0px -68% 0px" });
    for (const day of days.current.querySelectorAll(".cx-guide-day")) observer.observe(day);
    return () => observer.disconnect();
  }, [selected, trip.dayRows.length]);
  const select = (number: number) => {
    if (number === selected) return;
    scrollToDay.current = number;
    setSelected(number);
  };
  const cover = <section className="cx-cover cx-guide-cover cx-bound">
      <div className="cx-guide-title cx-stack">
        <div className="cx-stack cx-guide-heading">
          <BrandLogo trip={trip} />
          <p className="cx-meta">{trip.proposal.destination}</p>
          <CoverTitle title={trip.proposal.title} highlight={trip.proposal.coverHighlight} />
          {trip.proposal.client && <p className="cx-meta">{copy.preparedFor} {trip.proposal.client}</p>}
        </div>
        {trip.proposal.coverPhotos && trip.proposal.intro && <p className="cx-lede">{trip.proposal.intro}</p>}
        <TripFacts trip={trip} omitPrepared />
        <CustomerOptions trip={trip} cover />
        <div className="cx-guide-summary">
          <div className="cx-mini-price">
            <div><strong>{copy.price}</strong>{(!trip.total || trip.hasTax) && <span>{trip.total ? "Including taxes" : copy.pricePending}</span>}</div>
            {trip.total && <data value={trip.total}>{money(trip.total)}</data>}
          </div>
          <CoverAction />
        </div>
      </div>
      <CoverGallery trip={trip} variant={variant} open={open} />
    </section>;
  if (coverOnly) return cover;
  return <>{cover}
    <div className="cx-guide-contents cx-bound"><RouteStops trip={trip} variant={variant} />
        <PrintContents trip={trip} title={`${trip.days.length} days at a glance`} /></div>
    <section id="itinerary" tabIndex={-1} className="cx-guide-itinerary cx-bound cx-section">
      <h2 className={trip.days.length ? "cx-screen" : undefined}>{copy.days[variant]}</h2>
      {trip.days.length === 0 && <p>{copy.noDays(trip.firstName)}</p>}
      {trip.days.length > 0 && <div className="cx-guide-layout" data-filterable={canFilter || undefined}>
        {canFilter && <div className="cx-guide-filters cx-screen" role="group" aria-label="Filter itinerary days">
          <Button className="cx-control" aria-pressed={selected === 0} onClick={() => select(0)}>{copy.allDays}</Button>
          {trip.dayRows.map(({ day, pendingDays }) => <Button key={day.id} className="cx-control"
            aria-pressed={selected === day.number} aria-current={selected === 0 && visibleDay === day.number ? "location" : undefined}
            onClick={() => select(day.number)}>{dayRange(day, pendingDays)}</Button>)}
        </div>}
        <div className="cx-guide-days" ref={days}>
          {trip.dayRows.map(({ day, pendingDays }) => {
            const filtered = canFilter && selected !== 0 && selected !== day.number;
            const article = pendingDays ? <PendingDays days={pendingDays} className="cx-guide-day" filtered={filtered} />
              : <TripGuideDay trip={trip} day={day} open={open} filtered={filtered} />;
            return day.number === 1 ? <div className="cx-day-opening" key={day.id}>
              <h2 className="cx-paper">{copy.days[variant]}</h2>{article}
            </div> : <Fragment key={day.id}>{article}</Fragment>;
          })}
        </div>
      </div>}
    </section>
    <ClosingSections trip={trip} state={state} selectedDay={canFilter ? selected : 0} />
  </>;
}
