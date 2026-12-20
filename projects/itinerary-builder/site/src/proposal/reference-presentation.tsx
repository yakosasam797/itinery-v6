import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Avatar, Button, Icon, Modal, toast, type IconName } from "../../../src/index";
import { dateAt, dateLabel, type PlannerProposal } from "./direction-model";
import { money, serviceTypes } from "./model";
import { serviceStartTime } from "./service-order";
import { printCustomerItinerary } from "./customer-itinerary-print";
import { customerFact } from "./customer/customer-itinerary";
import { publicCustomerContact } from "./customer-contact";
import "./reference-presentation-source.css";
import "./reference-presentation.css";

const assetRoot = `${import.meta.env.BASE_URL}proposal-media/reference/`;
export const referenceAssets = {
  logo: assetRoot + "logo.png",
  shimla: assetRoot + "shimla-sunrise.jpg",
  manali: assetRoot + "manali-valley.jpg",
  snow: assetRoot + "manali-snow.jpg",
  film: assetRoot + "manali-film.mp4",
};
const sourcePhotos = [
  {
    src: referenceAssets.shimla,
    title: "Shimla, above the everyday",
    alt: "Shimla at sunrise, with forested hills and hillside homes",
    credit: "Photo by Ibrahim Bennett / Pexels",
    note: "Destination inspiration",
  },
  {
    src: referenceAssets.manali,
    title: "Manali, a wider horizon",
    alt: "Aerial view over Manali valley toward snow-capped mountains",
    credit: "Photo by Preyansh patel / Pexels",
    note: "Destination inspiration",
  },
  {
    src: referenceAssets.snow,
    title: "A different season in the hills",
    alt: "Snow-covered mountains and forest near Manali",
    credit: "Photo by Vikash Singh / Pexels",
    note: "Seasonal inspiration · Weather varies",
  },
];
export function printReferencePresentation(
  target?: HTMLElement | null,
  onError: () => void = () => toast("Could not prepare the PDF.", { tone: "danger" }),
) {
  if (!target) return;
  void printCustomerItinerary(target).catch(onError);
}
export type PresentationProps = {
  p: PlannerProposal;
  priceComplete?: boolean;
  compact?: boolean;
  version?: number;
  expires?: string;
  agency?: string;
  advisor?: string;
  onDecision?: (decision: "Accepted" | "Declined") => void;
  onRequestChanges?: () => void;
  onDownload?: () => void;
  assets?: Record<string, string>;
  readOnly?: boolean;
  shareUrl?: string;
};

export function ReferencePresentation({
  p,
  priceComplete = true,
  compact = false,
  version,
  expires,
  agency = "Wanderlust Travel",
  advisor: assignedAdvisor = "Your travel team",
  onDecision,
  onRequestChanges,
  onDownload,
  assets,
  readOnly = false,
  shareUrl,
}: PresentationProps) {
  const shell = useRef<HTMLDivElement>(null),
    root = useRef<HTMLDivElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const [gallery, setGallery] = useState<number | null>(null),
    [film, setFilm] = useState(false),
    [filmFailed, setFilmFailed] = useState(false),
    [share, setShare] = useState(false);
  const [agreement, setAgreement] = useState(false),
    [list, setList] = useState(readOnly),
    [activeDay, setActiveDay] = useState(0);
  const [frameHeight, setFrameHeight] = useState(800),
    [notice, setNotice] = useState("");
  const [printError, setPrintError] = useState(false);
  const prefix = useId().replace(/:/g, "");
  const id = (part: string) => `${prefix}-${part}`;
  const contact = publicCustomerContact(p.customerContact);
  const advisor = contact?.name ?? assignedAdvisor;
  const total =
    p.quotedPrice ??
    p.days
      .flatMap((d) => d.services)
      .filter((s) => !s.optional)
      .reduce((n, s) => n + s.price, 0);
  const price = priceComplete ? money(total) : "Awaiting rates";
  const nights = Math.max(0, p.days.length - 1),
    end = dateAt(p.start, p.days.length - 1);
  const short = (date: string) =>
    new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
  const url = (value: string) => assets?.[value] || value;
  const sourceDestination = /shimla|manali|himachal/i.test(
    p.destination + " " + p.days.map((d) => d.location).join(" "),
  );
  const userPhotos = [
    ...new Map(
      [
        p.cover,
        ...p.days.map((d) => d.image || ""),
        ...p.days.flatMap((d) => d.services.map((s) => s.image)),
      ]
        .filter(Boolean)
        .map((src) => [
          src,
          {
            src,
            title: p.destination || "Your journey",
            alt: p.destination || "Proposal photograph",
            credit: "Selected for this proposal",
            note: "Proposal imagery",
          },
        ]),
    ).values(),
  ];
  const photos = sourceDestination
    ? sourcePhotos
    : userPhotos.length
      ? userPhotos.slice(0, 3)
      : [];
  const hero =
    p.cover ||
    p.days.find((d) => d.image)?.image ||
    (sourceDestination ? referenceAssets.shimla : "");
  const stays = p.days
    .flatMap((d) => d.services)
    .filter((s) => s.type === "Stay").length;
  const route = p.days.reduce<{ location: string; nights: number }[]>(
    (r, d, i) => {
      if (i === p.days.length - 1 && r.at(-1)?.location === d.location)
        return r;
      const last = r.at(-1);
      if (last?.location === d.location) last.nights++;
      else
        r.push({
          location: d.location,
          nights: i === p.days.length - 1 ? 0 : 1,
        });
      return r;
    },
    [],
  );
  const go = (part: string) => {
    const target = root.current?.querySelector<HTMLElement>(
      `[data-section="${part}"]`,
    );
    target?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    target?.focus({ preventScroll: true });
  };
  const goDay = (i: number) => {
    setActiveDay(i);
    go(`day-${i}`);
  };
  useEffect(() => {
    const host = shell.current;
    if (!host) return;
    const scroller = host.closest<HTMLElement>(
      "[data-presentation-scroll],.pf-client-paper",
    );
    const resize = () =>
      setFrameHeight(scroller?.clientHeight || window.innerHeight);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(scroller || host);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const scroller = host.closest<HTMLElement>(
      "[data-presentation-scroll],.pf-client-paper",
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            const i = Number((e.target as HTMLElement).dataset.dayIndex);
            if (Number.isInteger(i)) setActiveDay(i);
          }
      },
      { root: scroller, rootMargin: "-5% 0px -65% 0px", threshold: 0 },
    );
    host
      .querySelectorAll("[data-day-index]")
      .forEach((e) => observer.observe(e));
    return () => observer.disconnect();
  }, [p.days.length, list]);
  useEffect(() => {
    const cards = root.current?.querySelectorAll<HTMLElement>(".reference-day");
    if (!cards) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries)
        (entry.target as HTMLElement).style.setProperty(
          "--day-height",
          `${(entry.target as HTMLElement).offsetHeight}px`,
        );
    });
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [p.days, list]);
  useEffect(() => {
    const pause = () => {
      if (document.hidden) video.current?.pause();
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      document.removeEventListener("visibilitychange", pause);
      video.current?.pause();
    };
  }, []);
  const icon = (name: IconName) => (
    <span className="pb-icon">
      <Icon name={name} />
    </span>
  );
  const canRespond =
    !!onDecision && !readOnly && !compact && !p.decision && !p.revision;
  return (
    <div
      className="reference-presentation-shell"
      ref={shell}
      style={{ "--presentation-height": `${frameHeight}px` } as CSSProperties}
    >
      <div
        className="cpe-root fcp-root"
        ref={root}
        data-testid="reference-presentation"
      >
        <article className="cpe-document fcp-document">
          <p className="fcp-print-state">
            {version ? `Revision ${version}` : "Draft preview · Cannot approve"}{" "}
            · Read-only printed copy
          </p>
          <header className="fcp-brand-header">
            <a
              className="fcp-brand"
              href={`#${id("top")}`}
              onClick={(e) => {
                e.preventDefault();
                go("top");
              }}
            >
              <img src={url(referenceAssets.logo)} alt="Paryatech" />
              <span>
                <strong>{agency}</strong>
                <small>Journeys made personal.</small>
              </span>
            </a>
            <div className="fcp-utilities">
              <Button
                size="sm"
                leadingIcon="file-text"
                onClick={onDownload}
                disabled={!onDownload}
              >
                Download itinerary
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setPrintError(false);
                  printReferencePresentation(root.current, () => setPrintError(true));
                }}
              >
                Print / save PDF
              </Button>
              <Button
                className="fcp-share-proposal"
                size="sm"
                onClick={() => setShare(true)}
              >
                Share proposal
              </Button>
              {printError && <span role="alert">Could not prepare the PDF.</span>}
            </div>
          </header>
          <section
            className={`fcp-hero${hero ? "" : " fcp-hero-plain"}`}
            id={id("top")}
            data-section="top"
            tabIndex={-1}
          >
            {hero ? (
              <img
                className="fcp-hero-image"
                src={url(hero)}
                alt={
                  sourceDestination && !p.cover
                    ? sourcePhotos[0].alt
                    : p.destination
                }
                fetchPriority="high"
              />
            ) : null}
            <div className="fcp-hero-date">
              {icon("bookings")}
              <span>
                {short(p.start)} — {short(end)}
              </span>
              <span>
                {p.days.length} days / {nights} nights
              </span>
            </div>
            <div className="fcp-hero-copy">
              <p>Prepared for {p.client || "your party"}</p>
              <h1>{p.title}</h1>
              <div className="fcp-hero-location">
                {icon("map-pin")}
                {route
                  .map((r) => r.location)
                  .filter(Boolean)
                  .join(" → ") || p.destination}
              </div>
              <button
                className="fcp-hero-explore"
                onClick={() => go("itinerary")}
              >
                Explore your itinerary{icon("chevron-down")}
              </button>
            </div>
            {hero ? (
              <span className="fcp-hero-credit">
                {sourceDestination && !p.cover
                  ? "Destination inspiration · Photography via Pexels"
                  : "Selected for your proposal"}
              </span>
            ) : null}
            {sourceDestination ? (
              <button
                className="fcp-watch-film"
                onClick={() => {
                  setFilm(true);
                  setFilmFailed(false);
                }}
              >
                <span>{icon("camera")}</span>
                <span>
                  <strong>Feel the destination</strong>
                  <small>Watch a silent Manali film</small>
                </span>
              </button>
            ) : null}
          </section>
          <div className="fcp-trip-facts">
            <div>
              {icon("users")}
              <span>
                <small>Your travel party</small>
                <strong>
                  {p.travelers} traveller{p.travelers === 1 ? "" : "s"}
                </strong>
              </span>
            </div>
            <div>
              {icon("hotel")}
              <span>
                <small>Your selected stays</small>
                <strong>
                  {stays} stays · {p.rooms || 1} room
                  {(p.rooms || 1) === 1 ? "" : "s"}
                </strong>
              </span>
            </div>
            <button onClick={() => go("pricing")}>
              <span>
                <small>Price for your party</small>
                <strong>{price}</strong>
              </span>
              {icon("chevron-right")}
            </button>
          </div>
          <nav
            className="fcp-section-nav"
            aria-label="Customer proposal sections"
          >
            <button onClick={() => go("introduction")}>Your journey</button>
            <button onClick={() => go("itinerary")}>
              Day-by-day itinerary
            </button>
            <button onClick={() => go("pricing")}>Price & inclusions</button>
            <button onClick={() => go("decision")}>
              Review proposal{icon("chevron-right")}
            </button>
          </nav>
          <section
            className="fcp-introduction"
            id={id("introduction")}
            data-section="introduction"
            tabIndex={-1}
          >
            <div>
              <span className="fcp-small-heading">
                A little further from ordinary
              </span>
              <h2>
                {sourceDestination
                  ? "Slow mornings.\nMountain moments."
                  : "A little discovery.\nLasting memories."}
              </h2>
            </div>
            <div>
              <p>
                {p.intro ||
                  `${nights} nights through ${route.map((r) => r.location).join(", ")} with thoughtfully selected arrangements.`}
              </p>
              <div className="fcp-advisor">
                <Avatar name={advisor} size="sm" />
                <div>
                  <strong>{advisor}</strong>
                  <small>Your travel advisor</small>
                </div>
                {icon("handshake")}
              </div>
            </div>
          </section>
          <ol className="fcp-route-overview" aria-label="Overnight route">
            {route
              .filter((r) => r.location)
              .map((r, i) => (
                <li key={`${r.location}-${i}`}>
                  <span>{icon("map-pin")}</span>
                  <div>
                    <strong>{r.location}</strong>
                    <small>
                      {r.nights} night{r.nights === 1 ? "" : "s"}
                    </small>
                  </div>
                  {i < route.length - 1 ? icon("chevron-right") : null}
                </li>
              ))}
          </ol>
          {photos.length ? (
            <section
              className="fcp-destination-journal"
              aria-label="Destination photo journal"
            >
              <header>
                <h2>A glimpse of what awaits.</h2>
                <button className="fcp-text-link" onClick={() => setGallery(0)}>
                  View destination photos{icon("chevron-right")}
                </button>
              </header>
              <div className="fcp-photo-rail">
                {photos.map((photo, i) => (
                  <button
                    className="fcp-journal-photo"
                    key={photo.src}
                    onClick={() => setGallery(i)}
                  >
                    <img src={url(photo.src)} alt={photo.alt} loading="lazy" />
                    <span>
                      <strong>{photo.title}</strong>
                      <small>{photo.note}</small>
                    </span>
                    <i aria-hidden="true">{icon("plus")}</i>
                  </button>
                ))}
              </div>
              <p className="fcp-photo-note">
                {sourceDestination
                  ? "These destination images set the scene. Only listed services are included; photographs do not represent your hotel or guarantee weather."
                  : "Photographs selected for this proposal. Only the services listed in the itinerary are included."}
              </p>
            </section>
          ) : null}
          <div className="fcp-story-layout">
            <div className="fcp-story-main">
              <section
                className="fcp-itinerary"
                id={id("itinerary")}
                data-section="itinerary"
                tabIndex={-1}
              >
                <header className="fcp-itinerary-heading">
                  <div>
                    <span className="fcp-small-heading">
                      Your journey, day by day
                    </span>
                    <h2>{p.days.length} days to look forward to.</h2>
                  </div>
                  <span>
                    {short(p.start)} — {short(end)}
                  </span>
                </header>
                <div
                  className="fcp-date-rail"
                  role="group"
                  aria-label="Itinerary days"
                >
                  {p.days.map((day, i) => {
                    const date = new Date(`${dateAt(p.start, i)}T00:00:00Z`);
                    return (
                      <button
                        key={day.id}
                        aria-current={activeDay === i ? "step" : undefined}
                        onClick={() => goDay(i)}
                      >
                        <small>
                          {date.toLocaleDateString("en-IN", {
                            weekday: "short",
                            timeZone: "UTC",
                          })}
                        </small>
                        <strong>{date.getUTCDate()}</strong>
                        <span>Day {i + 1}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="cpe-stack-choice">
                  <p>
                    Scroll through your days. The next day joins the stack after
                    the full plan.
                  </p>
                  <button
                    className="cpe-text-button"
                    onClick={() => setList(!list)}
                  >
                    {list ? "Show stacked days" : "Read as a list"}
                  </button>
                </div>
                <div
                  className={`reference-day-stack${list ? " is-list" : ""}`}
                  aria-label="Day-by-day itinerary cards"
                >
                  {p.days.map((day, i) => {
                    const dayPhoto =
                      day.image ||
                      (sourceDestination
                        ? day.location.toLowerCase().includes("manali")
                          ? referenceAssets.manali
                          : referenceAssets.shimla
                        : "");
                    return (
                      <section
                        className="cpe-day fcp-day reference-day"
                        key={day.id}
                        data-section={`day-${i}`}
                        data-day-index={i}
                        tabIndex={-1}
                        aria-labelledby={id(`day-title-${i}`)}
                        style={{ zIndex: i + 1 }}
                      >
                        {!list ? (
                          <div className="reference-stack-label">
                            Day {String(i + 1).padStart(2, "0")}
                          </div>
                        ) : null}
                        <div className="reference-day-read">
                          <header className="cpe-day-header fcp-day-header">
                            <span className="cpe-day-number">
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            <div>
                              <p>
                                {dateLabel(dateAt(p.start, i))} · {day.location}
                              </p>
                              <h3 id={id(`day-title-${i}`)}>
                                {day.title || day.location || `Day ${i + 1}`}
                              </h3>
                            </div>
                          </header>
                          {dayPhoto ? (
                            <figure className="fcp-day-photo">
                              <img
                                src={url(dayPhoto)}
                                alt={day.location || `Day ${i + 1}`}
                                loading="lazy"
                              />
                              <figcaption>
                                {day.location} ·{" "}
                                {day.image
                                  ? "Your itinerary"
                                  : "Destination inspiration"}
                              </figcaption>
                            </figure>
                          ) : null}
                          <dl className="fcp-day-logistics">
                            <div>
                              <dt>Day starts</dt>
                              <dd>
                                {serviceStartTime(day.services) ||
                                  "At your own pace"}
                              </dd>
                            </div>
                            <div>
                              <dt>Travel plan</dt>
                              <dd>{day.title || day.location}</dd>
                            </div>
                            <div>
                              <dt>Meals</dt>
                              <dd>As included with each selected service</dd>
                            </div>
                          </dl>
                          {day.description ? (
                            <p className="fcp-day-story">{day.description}</p>
                          ) : null}
                          <div className="fcp-timeline cpe-timeline">
                            {day.services.map((s) => (
                              <article
                                className={`fcp-service${s.type === "Stay" ? " fcp-service-stay" : ""}`}
                                key={s.id}
                              >
                                <div className="fcp-service-time">
                                  <i />
                                  <span>{s.time || "Time to confirm"}</span>
                                </div>
                                <div className="fcp-service-content">
                                  <div className="fcp-service-type">
                                    {icon(
                                      serviceTypes.find(
                                        (t) => t.name === s.type,
                                      )?.icon || "ticket",
                                    )}
                                    <span>{s.type}</span>
                                    {s.optional ? (
                                      <small>
                                        Optional ·{" "}
                                        {(
                                          s as typeof s & {
                                            pricePending?: boolean;
                                          }
                                        ).pricePending
                                          ? "Price on request"
                                          : money(s.price)}
                                      </small>
                                    ) : null}
                                  </div>
                                  <h4>{s.title}</h4>
                                  <p>{s.description}</p>
                                  {s.customerStay ? (
                                    <>
                                      <div className="fcp-stay-dates">
                                        <span>
                                          <small>Check-in</small>
                                          <strong>
                                            {short(s.customerStay.checkIn)}
                                          </strong>
                                        </span>
                                        {icon("chevron-right")}
                                        <span>
                                          <small>Check-out</small>
                                          <strong>
                                            {short(s.customerStay.checkOut)}
                                          </strong>
                                        </span>
                                        <span>
                                          <small>Rooms</small>
                                          <strong>
                                            {s.customerStay.rooms}
                                          </strong>
                                        </span>
                                      </div>
                                      <ul className="fcp-service-inclusions">
                                        {[
                                          customerFact(s.customerStay.roomType),
                                          customerFact(s.customerStay.mealPlan),
                                        ]
                                          .filter(Boolean)
                                          .map((value) => (
                                            <li key={value}>{value}</li>
                                          ))}
                                      </ul>
                                    </>
                                  ) : null}
                                  {s.image && s.layout !== "text" ? (
                                    <img
                                      className="reference-service-photo"
                                      src={url(s.image)}
                                      alt={s.title}
                                      loading="lazy"
                                    />
                                  ) : null}
                                </div>
                              </article>
                            ))}
                            {p.days
                              .flatMap((d) => d.services)
                              .filter(
                                (s) =>
                                  s.customerStay &&
                                  s.customerStay.checkIn < dateAt(p.start, i) &&
                                  s.customerStay.checkOut >= dateAt(p.start, i),
                              )
                              .map((s) => (
                                <article
                                  className="fcp-service fcp-service-continuation"
                                  key={`continued-${s.id}`}
                                >
                                  <div className="fcp-service-time">
                                    <i />
                                    <span>
                                      {s.customerStay!.checkOut ===
                                      dateAt(p.start, i)
                                        ? "Check-out"
                                        : "Overnight"}
                                    </span>
                                  </div>
                                  <div className="fcp-service-content">
                                    <div className="fcp-service-type">
                                      {icon("hotel")}
                                      <span>
                                        {s.customerStay!.checkOut ===
                                        dateAt(p.start, i)
                                          ? "Hotel check-out"
                                          : "Your stay continues"}
                                      </span>
                                      <small>Already included</small>
                                    </div>
                                    <h4>{s.title}</h4>
                                    <p>
                                      {s.customerStay!.checkOut ===
                                      dateAt(p.start, i)
                                        ? `Check out today, ${dateLabel(s.customerStay!.checkOut)}. Confirm departure time and luggage storage with your advisor.`
                                        : `Your stay continues. Check out on ${dateLabel(s.customerStay!.checkOut)}.`}
                                    </p>
                                  </div>
                                </article>
                              ))}
                          </div>
                          {!day.services.length ? (
                            <div className="fcp-open-day">
                              <h4>A little room to explore</h4>
                              <p>Enjoy the day at your own pace.</p>
                            </div>
                          ) : null}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </section>
              <section
                className="fcp-pricing"
                id={id("pricing")}
                data-section="pricing"
                tabIndex={-1}
              >
                <header>
                  <span className="fcp-small-heading">
                    Your proposal, clearly priced
                  </span>
                  <h2>
                    The details behind
                    <br />
                    the memories.
                  </h2>
                </header>
                <div className="fcp-price-total">
                  <span>
                    <small>
                      Total for {p.travelers} traveller
                      {p.travelers === 1 ? "" : "s"}
                    </small>
                    <strong>{price}</strong>
                  </span>
                  <span>
                    INR{version ? ` · Revision ${version}` : " · Draft preview"}
                    {expires ? (
                      <>
                        <br />
                        Valid until {dateLabel(expires.slice(0, 10))}
                      </>
                    ) : null}
                  </span>
                </div>
                <dl className="fcp-breakdown">
                  <div>
                    <dt>
                      {p.customerQuote
                        ? "Itinerary price"
                        : "Itinerary price including applicable taxes"}
                    </dt>
                    <dd>
                      {priceComplete && p.customerQuote
                        ? money(p.customerQuote.itinerary)
                        : price}
                    </dd>
                  </div>
                  {p.customerQuote ? (
                    <div>
                      <dt>Selling tax</dt>
                      <dd>
                        {priceComplete
                          ? money(p.customerQuote.tax)
                          : "Awaiting rates"}
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Total for your party</dt>
                    <dd>{price}</dd>
                  </div>
                </dl>
                <div className="fcp-inclusions">
                  <div>
                    <h3>Included in your proposal</h3>
                    <ul>
                      {p.days
                        .flatMap((d) => d.services)
                        .filter((s) => !s.optional)
                        .map((s) => (
                          <li key={s.id}>
                            {icon(s.type === "Stay" ? "hotel" : "check")}
                            <span>{s.title}</span>
                          </li>
                        ))}
                      {p.inclusions
                        .split("\n")
                        .filter(Boolean)
                        .map((v, i) => (
                          <li key={`inclusion-${i}`}>
                            {icon("check")}
                            <span>{v}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                  <div>
                    <h3>Before you book</h3>
                    <h4>Not included</h4>
                    <ul>
                      {p.exclusions
                        .split("\n")
                        .filter(Boolean)
                        .map((v, i) => (
                          <li key={i}>{v}</li>
                        ))}
                    </ul>
                    <div className="fcp-important-notes">
                      <h4>Payment & cancellation terms</h4>
                      <p>
                        {p.terms ||
                          "Confirm payment and cancellation terms with your advisor."}
                      </p>
                    </div>
                    <details className="fcp-quote-details">
                      <summary>
                        What happens after approval?{icon("chevron-down")}
                      </summary>
                      <p>
                        Your approval records agreement to this proposal. Your
                        advisor can then prepare your booking and confirm
                        availability and payment separately.
                      </p>
                    </details>
                  </div>
                </div>
              </section>
            </div>
            <aside
              className="fcp-side-rail"
              aria-label="Customer proposal summary"
            >
              <div className="fcp-price-panel">
                <span>Made for {p.client}</span>
                <h2>
                  Your next
                  <br />
                  great escape.
                </h2>
                <strong>{price}</strong>
                <small>For your whole party · INR</small>
                <dl>
                  <div>
                    <dt>{icon("bookings")}Time away</dt>
                    <dd>
                      {p.days.length} days · {nights} nights
                    </dd>
                  </div>
                  <div>
                    <dt>{icon("users")}Travelling together</dt>
                    <dd>
                      {p.travelers} traveller{p.travelers === 1 ? "" : "s"}
                    </dd>
                  </div>
                  <div>
                    <dt>{icon("file-text")}Quote valid until</dt>
                    <dd>
                      {expires ? short(expires.slice(0, 10)) : "To confirm"}
                    </dd>
                  </div>
                </dl>
                <Button
                  variant="primary"
                  trailingIcon="chevron-right"
                  onClick={() => go("decision")}
                >
                  Review & approve
                </Button>
                <button className="fcp-text-link" onClick={() => go("pricing")}>
                  See price & inclusions
                </button>
                <p>
                  Not quite your perfect trip yet? You can ask your advisor for
                  a change.
                </p>
              </div>
              <nav className="fcp-outline" aria-label="Journey outline">
                <h3>Your journey at a glance</h3>
                {p.days.map((d, i) => (
                  <button
                    key={d.id}
                    aria-current={activeDay === i ? "step" : undefined}
                    onClick={() => goDay(i)}
                  >
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    <span>
                      <strong>{d.title || d.location || `Day ${i + 1}`}</strong>
                      <small>{short(dateAt(p.start, i))}</small>
                    </span>
                    {icon("chevron-right")}
                  </button>
                ))}
              </nav>
            </aside>
          </div>
          <section
            className="fcp-finish"
            id={id("decision")}
            data-section="decision"
            tabIndex={-1}
          >
            <div className="fcp-finish-copy">
              <span className="fcp-small-heading">Your next chapter</span>
              <h2>
                Shall we make
                <br />
                this journey yours?
              </h2>
              <p>
                Take a little time to explore your proposal. Your advisor can
                help refine the plan before you decide.
              </p>
              <div className="fcp-finish-price">
                <strong>{price}</strong>
                <span>
                  For your whole party
                  <br />
                  {version ? `Revision ${version}` : "Draft preview"}
                </span>
              </div>
            </div>
            <div className="fcp-response-actions">
              {p.decision ? (
                <div className="fcp-response-state" role="status">
                  <h3>Proposal {p.decision.status.toLowerCase()}</h3>
                  <p>
                    {p.decision.name} · {dateLabel(p.decision.at.slice(0, 10))}
                  </p>
                </div>
              ) : p.revision ? (
                <div className="fcp-response-state" role="status">
                  <h3>Changes requested</h3>
                  <p>{p.revision.note}</p>
                </div>
              ) : (
                <>
                  {!canRespond ? (
                    <p className="fcp-decision-state">
                      {version
                        ? "This customer version cannot receive a response. Check its validity and status in the workspace."
                        : "This is a draft preview. Create a customer version in the workspace before recording a response."}
                    </p>
                  ) : null}
                  <label className="fcp-agreement">
                    <input
                      type="checkbox"
                      checked={agreement}
                      onChange={(e) => setAgreement(e.target.checked)}
                      disabled={!canRespond}
                    />
                    <span>
                      I agree to the itinerary, price and terms
                      {version
                        ? ` of revision ${version}`
                        : " of this proposal"}
                      .
                    </span>
                  </label>
                  <Button
                    variant="primary"
                    trailingIcon="check"
                    disabled={!canRespond || !agreement}
                    onClick={() => onDecision?.("Accepted")}
                  >
                    Approve proposal
                  </Button>
                  <div className="fcp-secondary-decisions">
                    <Button
                      disabled={!canRespond || !onRequestChanges}
                      onClick={onRequestChanges}
                    >
                      Request changes
                    </Button>
                    <Button
                      disabled={!canRespond}
                      onClick={() => onDecision?.("Declined")}
                    >
                      Reject proposal
                    </Button>
                  </div>
                </>
              )}
              <p className="fcp-local-note">
                {shareUrl
                  ? "Your response is saved for your travel planner. Reservations and payments are handled separately."
                  : "Local preview · No message, reservation or payment is sent."}
              </p>
            </div>
          </section>
          <footer className="fcp-footer">
            <div>
              <strong>{agency}</strong>
              <span>Journeys made personal.</span>
              <small>Prepared by {advisor} · Powered by Paryatech</small>
            </div>
            {contact && (contact.phone || contact.email) && (
              <address className="fcp-print-contact">
                {contact.phone && <a href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}>{contact.phone}</a>}
                {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
              </address>
            )}
            <div>
              {sourceDestination ? (
                <span>
                  Destination photography via Pexels
                  <br />
                  Ibrahim Bennett · Preyansh patel · Vikash Singh
                </span>
              ) : (
                <span>Prepared for {p.client}</span>
              )}
            </div>
          </footer>
        </article>
        {!compact && !readOnly ? (
          <div className="fcp-mobile-review">
            <span>
              <small>For your party</small>
              <strong>{price}</strong>
            </span>
            <Button
              variant="primary"
              trailingIcon="chevron-right"
              onClick={() => go("decision")}
            >
              Review proposal
            </Button>
          </div>
        ) : null}
        <Modal
          open={gallery !== null}
          onOpenChange={(open) => {
            if (!open) setGallery(null);
          }}
          title="A glimpse of your destination"
          size="lg"
        >
          <div className="fcp-modal-content fcp-gallery-view">
            {gallery !== null && photos[gallery] ? (
              <>
                <figure className="fcp-gallery">
                  <img
                    src={url(photos[gallery].src)}
                    alt={photos[gallery].alt}
                  />
                  <figcaption>
                    {photos[gallery].credit}.{" "}
                    {sourceDestination
                      ? "Not a photograph of your selected hotel; weather varies."
                      : photos[gallery].note}
                  </figcaption>
                </figure>
                <div className="fcp-gallery-controls">
                  <Button
                    size="sm"
                    disabled={gallery === 0}
                    onClick={() => setGallery(gallery - 1)}
                  >
                    Previous photo
                  </Button>
                  <span>
                    {gallery + 1} of {photos.length}
                  </span>
                  <Button
                    size="sm"
                    disabled={gallery === photos.length - 1}
                    onClick={() => setGallery(gallery + 1)}
                  >
                    Next photo
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        </Modal>
        <Modal
          open={film}
          onOpenChange={(open) => {
            if (!open) video.current?.pause();
            setFilm(open);
          }}
          title="A little closer to Manali"
          size="lg"
        >
          <div className="fcp-modal-content fcp-film-modal">
            {filmFailed ? (
              <div className="fcp-film-error">
                <Icon name="camera" />
                <h3>The film could not be loaded.</h3>
                <Button onClick={() => setFilmFailed(false)}>Try again</Button>
              </div>
            ) : (
              <video
                ref={video}
                src={url(referenceAssets.film)}
                poster={url(referenceAssets.manali)}
                controls
                playsInline
                preload="none"
                aria-label="Silent Manali valley destination film"
                onError={() => setFilmFailed(true)}
              />
            )}
            <p>
              A silent glimpse of Manali by Preyansh patel. Destination
              inspiration only; no hotel, activity or weather condition is
              implied.
            </p>
            <small>
              Playback pauses when your tab is hidden or this view closes.
            </small>
          </div>
        </Modal>
        <Modal
          open={share}
          onOpenChange={setShare}
          title="Share proposal"
          description="Share a saved customer copy."
          footer={<Button onClick={() => setShare(false)}>Close</Button>}
        >
          <div className="fcp-modal-content">
            {shareUrl ? (
              <>
                <label>
                  Customer link
                  <input
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </label>
                <Button
                  onClick={async () => {
                    await navigator.clipboard.writeText(shareUrl);
                    setNotice("Customer link copied.");
                  }}
                >
                  Copy customer link
                </Button>
              </>
            ) : (
              <p>
                This local workspace has no published customer link. Download
                the customer itinerary to share a copy.
              </p>
            )}
            <Button
              leadingIcon="download"
              disabled={!onDownload}
              onClick={() => {
                onDownload?.();
                setNotice("Customer itinerary download requested.");
              }}
            >
              Download itinerary
            </Button>
          </div>
        </Modal>
        {notice ? (
          <span className="pt-sr-only" role="status">
            {notice}
          </span>
        ) : null}
      </div>
    </div>
  );
}
