import { useId, useRef, useState, type ReactNode } from "react";
import { Button, TextLink } from "@paryatech/ui";
import { createFormatters } from "@paryatech/format";
import { addDays, validRange } from "../supply/dates";
import { printCustomerItinerary } from "./customer-itinerary-print";
import { publicCustomerContact } from "./customer-contact";
import type { PlannerDay, PlannerProposal } from "./direction-model";
import { journeyPhotos, type JourneyPhoto } from "./example-journey-atlas";
import type { Service } from "./model";
import { CustomerDecisionBar } from "./customer-decision-bar";
import { CustomerPhotoViewer } from "./customer-photo-viewer";
import { CustomerPhotoCredits } from "./customer-photo-credits";
import "./journey-atlas.css";
import { customerFact } from "./customer/customer-itinerary";

type Place = { name: string; note?: string; day: number; photo?: JourneyPhoto; named?: boolean };
type Viewer = { photos: JourneyPhoto[]; index: number };
type OpenPhoto = (photos: JourneyPhoto[], index: number) => void;
type JourneyProps = { proposal: PlannerProposal; complete: boolean; actions?: ReactNode };

const format = createFormatters();
const plural = (count: number, one: string, many = one + "s") => `${count} ${count === 1 ? one : many}`;
const money = (amount: number) => format.money(amount, { minimumFractionDigits: 0 });
const photoFor = (src: string, label: string): JourneyPhoto => journeyPhotos.find((photo) => photo.src === src) || { src, label };

/** Every customer photo for a day, main photo first, without duplicates. */
function dayPhotos(day: PlannerDay): JourneyPhoto[] {
  const label = day.location || day.title;
  const sources = [
    ...(day.image ? [{ src: day.image, label }] : []),
    ...day.services.filter(({ image }) => image).map(({ image, title }) => ({ src: image, label: title })),
    ...(day.gallery ?? []).map((src) => ({ src, label })),
  ];
  const seen = new Set<string>();
  return sources.filter(({ src }) => !seen.has(src) && seen.add(src)).map(({ src, label }) => photoFor(src, label));
}

function places(proposal: PlannerProposal): Place[] {
  const found = new Map<string, Place>();
  proposal.days.forEach((day, index) => {
    for (const name of day.location.split("→").map((part) => part.trim()).filter(Boolean)) {
      const existing = found.get(name);
      if (existing?.named) continue;
      const stop = proposal.route?.stops.find(({ city }) => city === name);
      const photos = dayPhotos(day);
      const named = photos.find(({ label }) => label.includes(name));
      found.set(name, {
        name, day: existing?.day ?? index, named: Boolean(named),
        note: stop?.nights ? plural(stop.nights, "night") : stop ? "Passing through" : undefined,
        photo: named ?? existing?.photo ?? photos[0],
      });
    }
  });
  return [...found.values()];
}

/** The cover photo plus up to two photos of other places, so any trip opens with a sense of range. */
function coverPhotos(proposal: PlannerProposal, stops: Place[]): JourneyPhoto[] {
  const main = proposal.cover ? photoFor(proposal.cover, proposal.destination || proposal.title) : stops.find(({ photo }) => photo)?.photo;
  if (!main) return [];
  const seen = new Set([main.src]);
  const others = stops.flatMap(({ photo }) => {
    if (!photo || seen.has(photo.src)) return [];
    seen.add(photo.src);
    return [photo];
  });
  const picks = others.length > 2 ? [others[Math.floor(others.length / 2)], others[others.length - 1]] : others;
  return [main, ...picks];
}

/** "Bali, from the coast to Ubud" → "Bali," + an italic "from the coast to Ubud". */
function Title({ text }: { text: string }) {
  const comma = text.indexOf(",");
  if (comma < 1 || comma === text.length - 1) return <>{text}</>;
  return <>{text.slice(0, comma + 1)} <em>{text.slice(comma + 1).trim()}</em></>;
}

function Photo({ photos, index, open, className, eager = false }: { photos: JourneyPhoto[]; index: number; open: OpenPhoto; className: string; eager?: boolean }) {
  const photo = photos[index];
  return (
    <figure className={className}>
      <Button variant="link" onClick={() => open(photos, index)} aria-label={`View photo of ${photo.label}`}>
        <img src={photo.src} alt={photo.label} loading={eager ? "eager" : "lazy"} />
      </Button>
      <figcaption>{photo.label}</figcaption>
    </figure>
  );
}

function Entry({ service }: { service: Service }) {
  const stay = service.customerStay;
  const details = stay && [
    validRange({ from: stay.checkIn, to: stay.checkOut }) && format.dateRange(stay.checkIn, stay.checkOut),
    plural(stay.rooms, "room"), customerFact(stay.roomType), customerFact(stay.mealPlan),
  ].filter(Boolean);
  return (
    <li>
      <div className="ja-entry-when">
        {service.time && <time>{service.time}</time>}
        <span>{service.type}</span>
      </div>
      <div>
        <h4>{service.title}</h4>
        {service.description && <p>{service.description}</p>}
        {details && <p className="ja-entry-note">{details.join(" · ")}</p>}
        {service.optional && <p className="ja-entry-note">Optional{service.price > 0 ? ` · ${money(service.price)}` : " · Ask your planner for a price"}</p>}
      </div>
    </li>
  );
}

function Day({ day, index, id, date, open }: { day: PlannerDay; index: number; id: string; date?: string; open: OpenPhoto }) {
  const photos = dayPhotos(day);
  const titleId = id + "-title";
  return (
    <article className="ja-day" id={id} aria-labelledby={titleId}>
      <aside className="ja-day-when" aria-label={`Day ${index + 1}`}>
        <span>Day</span>
        <strong>{String(index + 1).padStart(2, "0")}</strong>
        {date && <time dateTime={date}>{format.dayLabel(date)}</time>}
        {day.location && <span className="ja-day-place">{day.location}</span>}
      </aside>
      <div className="ja-day-body" data-photo={photos.length > 0}>
        <div className="ja-day-copy">
          <h3 id={titleId}>{day.title || `Day ${index + 1}`}</h3>
          {day.description && <p>{day.description}</p>}
        </div>
        {photos.length > 0 && <Photo photos={photos} index={0} open={open} className="ja-day-photo" />}
        {!!day.services.length && <ul className="ja-entries">{day.services.map((service) => <Entry key={service.id} service={service} />)}</ul>}
        {photos.length > 1 && (
          <ul className="ja-strip" aria-label={`More photos from day ${index + 1}`}>
            {photos.slice(1).map((photo, offset) => (
              <li key={photo.src}><Photo photos={photos} index={offset + 1} open={open} className="ja-strip-photo" /></li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export function JourneyAtlas({ proposal, complete, actions }: JourneyProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<Viewer>();
  const [preparing, setPreparing] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const stops = places(proposal);
  const lastDay = proposal.start && addDays(proposal.start, Math.max(0, proposal.days.length - 1));
  const quote = complete ? proposal.customerQuote : undefined;
  const nights = proposal.route?.stops.reduce((total, stop) => total + stop.nights, 0);
  const contact = publicCustomerContact(proposal.customerContact);
  const cover = coverPhotos(proposal, stops);
  const credited = new Set(proposal.days.flatMap(dayPhotos).concat(cover).map(({ src }) => src));
  const credits = journeyPhotos.filter((photo) => photo.author && credited.has(photo.src));
  const terms = [
    { title: "What’s included", value: proposal.inclusions },
    { title: "What’s separate", value: proposal.exclusions },
    { title: "Booking and cancellations", value: proposal.terms },
  ].filter(({ value }) => value.trim());
  const dayId = (index: number) => `${id}-day-${index + 1}`;
  const open: OpenPhoto = (photos, index) => setViewer({ photos, index });

  async function savePdf() {
    if (!root.current) return;
    setPreparing(true);
    setPdfError(false);
    try {
      await printCustomerItinerary(root.current);
    } catch {
      setPdfError(true);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <div className="journey-atlas" data-layout="journey-atlas" data-theme="light" ref={root}>
      <div className="ja-page">
        <header className="ja-masthead">
          <span className="ja-wordmark">Paryatech <span>journeys</span></span>
          <nav aria-label="Proposal sections">
            {!!proposal.days.length && <a href={`#${id}-itinerary`}>Itinerary</a>}
            <a href={`#${id}-price`}>Trip price</a>
            {contact && <a href={`#${id}-planner`}>Get in touch</a>}
          </nav>
          <div className="ja-utility">
            <Button leadingIcon="print" loading={preparing} onClick={() => void savePdf()}>Save as PDF</Button>
            {pdfError && <span role="alert">PDF unavailable. Try again.</span>}
          </div>
        </header>

        <header className="ja-cover">
          <p className="ja-cover-context">
            <span>{proposal.destination}</span>
            {!!proposal.days.length && <span>{plural(proposal.days.length, "day")}{!!nights && `, ${plural(nights, "night")}`}</span>}
          </p>
          {/* paryatech-ignore-next-line no-raw-heading -- The customer document has a bespoke editorial cover and no staff page header. */}
          <h1><Title text={proposal.title} /></h1>
          <div className="ja-cover-row">
            {proposal.intro && <p className="ja-lede">{proposal.intro}</p>}
            <dl className="ja-facts">
              {proposal.client && <div><dt>Prepared for</dt><dd>{proposal.client}</dd></div>}
              {lastDay && <div><dt>Travel dates</dt><dd>{format.dateRange(proposal.start, lastDay)}</dd></div>}
              <div><dt>Travellers</dt><dd>{plural(proposal.travelers, "traveller")}</dd></div>
              {quote && <div><dt>Trip price</dt><dd>{money(quote.total)}</dd></div>}
            </dl>
          </div>
          {!!cover.length && <div className="ja-cover-photos" data-count={cover.length}>
            {cover.map((photo, index) => <Photo key={photo.src} photos={cover} index={index} open={open} className="ja-cover-photo" eager={index === 0} />)}
          </div>}
        </header>

        {!!stops.length && (
          <section className="ja-places" aria-labelledby={id + "-places"}>
            <div className="ja-heading">
              <h2 id={id + "-places"}>Places along the way</h2>
              {proposal.route?.startCity && proposal.route.endCity && <p>{proposal.route.startCity === proposal.route.endCity ? `Round trip from ${proposal.route.startCity}` : `${proposal.route.startCity} to ${proposal.route.endCity}`}</p>}
            </div>
            <ol className="ja-place-list">
              {stops.map(({ name, day, note, photo }, index) => (
                <li key={name}>
                  <a href={`#${dayId(day)}`}>
                    <span className="ja-place-image">{photo && <img src={photo.src} alt="" loading="lazy" />}</span>
                    <span className="ja-place-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <strong>{name}</strong>
                    <span className="ja-place-note">{note ?? `From day ${day + 1}`}</span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        )}

        {!!proposal.days.length && (
          <section className="ja-itinerary" aria-labelledby={id + "-itinerary"}>
            <div className="ja-heading">
              <h2 id={id + "-itinerary"}>Day by day</h2>
              <p>Tap any photo to enlarge it</p>
            </div>
            {proposal.days.map((day, index) => <Day key={day.id} day={day} index={index} id={dayId(index)}
              date={proposal.start ? addDays(proposal.start, index) : undefined} open={open} />)}
          </section>
        )}

        <div className="ja-booking">
          <section className="ja-price" id={id + "-price"} aria-labelledby={id + "-price-title"}>
            <h2 id={id + "-price-title"}>Trip price</h2>
            {quote ? <>
              <p className="ja-total">{money(quote.total)}</p>
              <p>For {plural(proposal.travelers, "traveller")}, including tax</p>
              <dl>
                <div><dt>Itinerary</dt><dd>{money(quote.itinerary)}</dd></div>
                <div><dt>Taxes</dt><dd>{money(quote.tax)}</dd></div>
              </dl>
            </> : <p>Price to be confirmed</p>}
          </section>
          {!!terms.length && <section className="ja-terms" aria-labelledby={id + "-terms"}>
            <h2 id={id + "-terms"}>Before you book</h2>
            <dl>{terms.map(({ title, value }) => <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>
          </section>}
        </div>

        {contact && <section className="ja-planner" id={id + "-planner"} aria-labelledby={id + "-planner-title"}>
          <div>
            <h2 id={id + "-planner-title"}>Your travel planner</h2>
            <p>For questions about the trip or changes to the itinerary, get in touch with {contact.name.split(" ")[0]}.</p>
          </div>
          <address>
            <strong>{contact.name}</strong>
            {contact.role && <span>{contact.role}</span>}
            {contact.phone && <TextLink href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}>{contact.phone}</TextLink>}
            {contact.email && <TextLink href={`mailto:${contact.email}`}>{contact.email}</TextLink>}
          </address>
        </section>}

        {!!credits.length && <footer className="ja-footer">
          <CustomerPhotoCredits>
            <p>Photographs via Wikimedia Commons, cropped for display.</p>
            <ul>{credits.map((item) => <li key={item.src}><a href={item.source}>{item.label}</a> by {item.author} · <a href={item.licenseUrl}>{item.license}</a></li>)}</ul>
          </CustomerPhotoCredits>
        </footer>}
      </div>

      <CustomerDecisionBar total={quote?.total}
        contactId={contact?.phone || contact?.email ? id + "-planner" : undefined}>{actions}</CustomerDecisionBar>
      {viewer && <CustomerPhotoViewer title="Trip photograph" wrap
        photos={viewer.photos.map(({ src, label, author, source }) => ({ src, caption: label, credit: author, creditUrl: source }))}
        selected={viewer.photos[viewer.index].src}
        onSelect={(src) => setViewer(src ? { ...viewer, index: viewer.photos.findIndex((photo) => photo.src === src) } : undefined)} />}
    </div>
  );
}
