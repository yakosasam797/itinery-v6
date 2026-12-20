import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@paryatech/ui";
import { DayEntries, DayHeader, DayMediaExpander, DayPhotos, PendingDays, WeatherChip, type OpenPictures } from "./customer/customer-days";
import type { CustomerDay } from "./customer/customer-itinerary";
import { ClosingSections, CoverGallery, CoverTitle, CustomerOptions, PrintContents, RailArrow, RouteStops, type TemplateProps } from "./customer/customer-layout-parts";
import { BrandLogo, CoverAction, TripFacts } from "./customer/customer-sections";
import { PastGuestsStrip } from "./customer/past-guests";
import { copy } from "./customer/customer-copy";
import { isVariantC } from "./variant";
import "./journey-bali.css";

const baliPreferenceKey = "parya.customer.bali.list.v1";

/** One postcard day of the Bali journey atlas. V4 · H's day editor previews a day with this same component. */
export function BaliDay({ trip, day, open, list, count }: { trip: TemplateProps["trip"]; day: CustomerDay; open: OpenPictures; list: boolean; count: number }) {
  return <article id={`day-${day.number}`} className="cx-day cx-bali-card"
        role={!list ? "group" : undefined} aria-roledescription={!list ? "day" : undefined} aria-label={!list ? `Day ${day.number} of ${count}` : undefined}>
        {day.pictures.length > 0 && <div className="cx-bali-card-image cx-stack">
          <DayPhotos day={day} variant="bali" open={open} />
          {day.pictures[0]?.kind === "photo" && <WeatherChip weather={day.weather} place={day.location} compact />}
        </div>}
        <div className="cx-bali-card-copy cx-stack">
          <DayHeader day={day} weather={false} />
          <WeatherChip weather={day.weather} place={day.location} plain={day.pictures[0]?.kind === "photo"} />
          {day.description && <p>{day.description}</p>}
          <DayEntries day={day} variant="bali" firstName={trip.firstName} />
          <DayMediaExpander day={day} variant="bali" open={open} onlineUrl={trip.onlineUrl} />
        </div>
      </article>;
}

function BaliDays({ trip, open }: Pick<TemplateProps, "trip" | "open">) {
  const [active, setActive] = useState(0);
  const [preferList, setList] = useState(() => {
    try { return localStorage.getItem(baliPreferenceKey) === "true"; }
    catch { return false; }
  });
  const [height, setHeight] = useState<number>();
  const rail = useRef<HTMLDivElement>(null);
  const current = useRef(0);
  const count = trip.dayRows.length;
  const list = preferList || Boolean(trip.selection && count <= 1);
  useEffect(() => {
    const target = rail.current?.children[active];
    if (!target || list || !("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(() => setHeight(Math.ceil(target.getBoundingClientRect().height)));
    observer.observe(target);
    return () => observer.disconnect();
  }, [active, list, count]);
  const step = (index: number) => {
    const destination = Math.max(0, Math.min(count - 1, index));
    const parent = rail.current;
    const element = parent?.children[destination] as HTMLElement | undefined;
    if (parent && element) parent.scrollTo({ left: element.offsetLeft, behavior: "auto" });
  };
  function toggleList() {
    const next = !list;
    setList(next);
    setHeight(undefined);
    current.current = 0;
    setActive(0);
    try { localStorage.setItem(baliPreferenceKey, String(next)); } catch { /* Preference is session-local. */ }
  }
  return <section id="itinerary" tabIndex={-1} className="cx-bali-days cx-bound cx-section">
    <div className="cx-bali-day-title"><h2>{copy.days.bali}</h2>
      {count > 1 && !list && <div className="cx-rail-controls cx-screen">
        <RailArrow direction="left" onClick={() => step(active - 1)} disabled={active === 0} />
        <span aria-live="polite">{active + 1} / {count}</span>
        <RailArrow direction="right" onClick={() => step(active + 1)} disabled={active === count - 1} />
      </div>}
    </div>
    {count === 0 && <p>{copy.noDays(trip.firstName)}</p>}
    <div className="cx-bali-day-grid" ref={rail} data-list={list || undefined}
      style={!list && height ? { "--cx-rail-height": `${height}px` } as CSSProperties : undefined}
      role={!list ? "region" : undefined} aria-roledescription={!list ? "carousel" : undefined} aria-label={!list ? copy.days.bali : undefined} tabIndex={!list && count > 1 ? 0 : undefined}
      onScroll={(event) => {
        const element = event.currentTarget;
        const stepWidth = (element.children[1] as HTMLElement | undefined)?.offsetLeft;
        const index = stepWidth ? Math.round(element.scrollLeft / stepWidth) : 0;
        if (index !== current.current) { current.current = index; setActive(index); }
      }}
      onKeyDown={(event) => {
        if (list || event.target !== event.currentTarget || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        step(active + (event.key === "ArrowRight" ? 1 : -1));
      }}>
      {trip.dayRows.map(({ day, pendingDays }) => pendingDays
        ? <PendingDays key={day.id} days={pendingDays} className="cx-bali-card" />
        : <BaliDay key={day.id} trip={trip} day={day} open={open} list={list} count={trip.days.length} />)}
      {count > 1 && <span className="cx-bali-rail-end" aria-hidden="true" />}
    </div>
    {count > 1 && <div className="cx-bali-list-toggle cx-screen">
      {!list && <div className="cx-rail-dots" aria-hidden="true">{trip.dayRows.map(({ day }, index) => <span key={day.id} data-active={active === index || undefined} />)}</div>}
      <Button className="cx-control" variant="ghost" onClick={toggleList}>{list ? "Browse days as postcards" : "See all days as a list"}</Button>
    </div>}
  </section>;
}

export function JourneyBali({ trip, state, open, coverOnly }: TemplateProps) {
  const c = isVariantC();
  const cover = <section className="cx-cover cx-bali-cover" data-photo={Boolean(trip.coverPhotos.length) || undefined}>
      <CoverGallery trip={trip} variant="bali" open={open} />
      <div className="cx-bound cx-bali-cover-copy cx-stack">
        <BrandLogo trip={trip} overPhoto={Boolean(trip.coverPhotos.length)} />
        <p className="cx-destination">{trip.proposal.destinationLine ?? trip.proposal.destination}</p>
        <CoverTitle title={trip.proposal.title} />
        {trip.proposal.coverPhotos && trip.proposal.intro && <p className="cx-lede">{trip.proposal.intro}</p>}
        <div className="cx-bali-cover-bottom">
          <p>{[trip.dates, trip.length, trip.travellers].filter(Boolean).join(" · ")}</p>
          <CoverAction />
        </div>
      </div>
    </section>;
  if (coverOnly) return cover;
  return <>{cover}
    <div className="cx-bali-flow">
      <div className="cx-route-pages">
        <div className="cx-bound cx-bali-facts"><TripFacts trip={trip} /><CustomerOptions trip={trip} cover /></div>
        {!c && <PastGuestsStrip guests={trip.guests} open={open} />}
        <RouteStops trip={trip} variant="bali" />
        <div className="cx-bound"><PrintContents trip={trip} title="Your days at a glance" /></div>
      </div>
      <BaliDays trip={trip} open={open} />
      <ClosingSections trip={trip} state={state} afterLogistics={c && <PastGuestsStrip guests={trip.guests} open={open} />} />
    </div>
  </>;
}
