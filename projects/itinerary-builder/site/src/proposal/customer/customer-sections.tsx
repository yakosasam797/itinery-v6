import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button, Icon, IconButton } from "@paryatech/ui";
import { formatPlannerPhone } from "../customer-contact";
import { printCustomerItinerary } from "../customer-itinerary-print";
import { WhatsAppLink, WhatsAppMark } from "./whatsapp";
import { copy, familyCopy, readyCopy } from "./customer-copy";
import { money, type CustomerItinerary, type CustomerVariant } from "./customer-itinerary";
import { FamilyTotals } from "./family-totals";
import { isRouteFirst, isVariantC } from "../variant";
import { isLongTermsText, termRows, visibleCustomTerms } from "../v4n/n-terms-model";

export type AcceptState = { onAccept?: () => void; accepted?: boolean; expired?: boolean };

export function BrandLogo({ trip, overPhoto = false }: { trip: CustomerItinerary; overPhoto?: boolean }) {
  const { logo, agencyName } = trip.kit;
  const src = logo?.light;
  return src
    ? <span className="cx-logo" data-plate={overPhoto || undefined}><img src={src} alt={agencyName} /></span>
    : <span className="cx-wordmark" data-plate={overPhoto || undefined}>{agencyName}</span>;
}

export function CustomerChrome({ trip, root, state, viewerOpen, serverPdf, children }: {
  trip: CustomerItinerary; root: RefObject<HTMLElement | null>; state: AcceptState; viewerOpen: boolean; children: ReactNode;
  /** V4 · F: download a server-rendered PDF instead of opening the print dialog. */
  serverPdf?: (article: HTMLElement) => Promise<unknown>;
}) {
  const [pdfState, setPdfState] = useState<"ready" | "pending" | "error">("ready");
  const [visible, setVisible] = useState({ pastCover: false, price: false, breakdown: false, planner: false });
  useEffect(() => {
    const cover = root.current?.querySelector(".cx-cover");
    const price = root.current?.querySelector("#trip-price");
    const planner = root.current?.querySelector("#your-planner");
    const breakdown = root.current?.querySelector("#price-breakdown");
    if (!cover || !price || !planner) return;
    const observer = new IntersectionObserver((entries) => {
      setVisible((previous) => {
        const next = { ...previous };
        for (const entry of entries) {
          if (entry.target === cover) next.pastCover = entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0);
          if (entry.target === price) next.price = entry.isIntersecting;
          if (entry.target === breakdown) next.breakdown = entry.isIntersecting;
          if (entry.target === planner) next.planner = entry.isIntersecting;
        }
        return next;
      });
    });
    for (const element of [cover, price, planner, breakdown]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [root]);
  async function print() {
    if (!root.current || pdfState === "pending") return;
    setPdfState("pending");
    try {
      await (serverPdf ? serverPdf(root.current) : printCustomerItinerary(root.current));
      setPdfState("ready");
    } catch { setPdfState("error"); }
  }

  return <>
    {visible.pastCover && !viewerOpen && <header className="cx-header cx-screen">
      <div className="cx-header-inner cx-bound">
        <strong>{trip.kit.agencyName}</strong>
        <div className="cx-header-actions">
          <IconButton className="cx-pdf-icon" icon="download" variant="ghost" label={copy.pdf} onClick={print} disabled={pdfState === "pending"} />
          {!trip.selection && !visible.price && !visible.breakdown && trip.total && <AcceptButton state={state} />}
        </div>
      </div>
    </header>}
    {children}
    <div className="cx-footer-pdf cx-screen cx-bound">
      <Button variant="tertiary" leadingIcon="download" onClick={print} loading={pdfState === "pending"}>{copy.pdf}</Button>
    </div>
    {pdfState !== "ready" && <p className="cx-pdf-feedback cx-screen cx-bound" role={pdfState === "error" ? "alert" : "status"}>
      {pdfState === "pending" ? copy.pdfBusy : copy.pdfError(trip.firstName)}
    </p>}
    {!trip.selection && visible.pastCover && !visible.price && !visible.breakdown && !visible.planner && !viewerOpen && <ActionBar trip={trip} state={state} />}
  </>;
}

export function TripFacts({ trip, omitPrepared = false, coverDates = false }: {
  trip: CustomerItinerary; omitPrepared?: boolean; coverDates?: boolean;
}) {
  const facts = [
    [copy.preparedFor, omitPrepared ? "" : trip.proposal.client],
    [copy.dates, trip.dates], [copy.length, trip.length], [copy.travellers, trip.travellers], [copy.route, trip.route],
  ];
  return <dl className="cx-facts" data-cover-dates={coverDates || undefined}>
    {facts.map(([label, value]) => value && <div key={label} data-dates={label === copy.dates || undefined}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function AcceptButton({ state }: { state: AcceptState }) {
  return state.onAccept && !state.accepted && !state.expired
    ? <Button variant="primary" className="cx-control cx-primary" onClick={state.onAccept}>{copy.accept}</Button>
    : null;
}

export function CoverAction() {
  return <div className="cx-cover-cta cx-screen">
    <a className="cx-cover-jump" href="#itinerary">{copy.seeTrip}<Icon name="arrow-down" /></a>
  </div>;
}

function ActionBar({ trip, state }: { trip: CustomerItinerary; state: AcceptState }) {
  return <aside className="cx-actionbar cx-screen" aria-label="Trip decision">
    <div className="cx-actionbar-total"><span>{copy.tripTotal}</span>
      {trip.total ? <data value={trip.total}>{money(trip.total)}</data> : <strong>Price on request</strong>}</div>
    {trip.whatsapp && <WhatsAppLink filled href={state.expired ? trip.whatsappChanges ?? trip.whatsapp : trip.whatsapp}
      className="cx-actionbar-whatsapp" label={copy.whatsappAria(trip.firstName)} />}
    {state.expired ? <span className="cx-decision-status">{copy.expired}</span>
      : state.accepted ? <span className="cx-decision-status" role="status"><Icon name="check" />{copy.accepted}</span>
      : trip.total && <AcceptButton state={state} />}
  </aside>;
}

export function PriceCard({ trip, state, disclosure, options }: {
  trip: CustomerItinerary; state: AcceptState; disclosure?: ReactNode; options?: ReactNode;
}) {
  const optional = [...new Map(trip.days.flatMap((day) => day.services).filter((item) => item.optional)
    .map((item) => [item.id, item])).values()];
  const tcs = trip.proposal.priceBreakdown?.tcs;
  const taxRate = trip.proposal.priceBreakdown?.taxes[0]?.ratePercent ?? (trip.quote && trip.quote.itinerary > 0 ? Math.round(trip.quote.tax / trip.quote.itinerary * 100) : 0);
  return <section id="trip-price" className="cx-price" aria-labelledby="cx-price-heading">
    <h2 id="cx-price-heading">{copy.price}</h2>
    {options}
    {trip.optionName && <p className="cx-paper">Option: {trip.optionName}</p>}
    {trip.total ? <>
      <data className="cx-price-total" value={trip.total}>{money(trip.total)}</data>
      {trip.travellers && <p className="cx-price-for">{copy.priceFor(trip.travellers, trip.hasTax)}</p>}
      {tcs && <p className="cx-price-tcs">{trip.selection && trip.familyPrices?.tcsByFamily && trip.payments?.billing === "per-family"
        ? familyCopy.tcs(tcs.ratePercent, money(tcs.amount))
        : <>TCS {tcs.ratePercent}% · {money(tcs.amount)} — you can claim this back</>}</p>}
      {trip.quote && <dl className="cx-price-lines">
        <div><dt>Trip</dt><dd>{money(trip.quote.itinerary)}</dd></div>
        {trip.quote.tax > 0 && <div><dt>Taxes (GST {taxRate}%)</dt><dd>{money(trip.quote.tax)}</dd></div>}
      </dl>}
      {trip.selection && <FamilyTotals families={trip.families} shares={trip.familyPrices?.familyShares}
        billing={trip.payments?.billing ?? trip.proposal.billing} lead={trip.leadName} planner={trip.firstName} fixed={trip.familyPrices?.fixed}
        tcsByFamily={trip.familyPrices?.tcsByFamily} />}
      {optional.length > 0 && <div className="cx-optional-price cx-screen"><h3>{copy.notInPrice}</h3>
        <ul>{optional.map((item) => <li key={item.id}>{item.title} · {(trip.proposal.priceBreakdown?.optional.find(({ serviceId }) => serviceId === item.id)?.prices?.map(({ who, amount }) => money(amount) + " " + who).join(" · ") ?? copy.optional(trip.proposal.priceBreakdown ? "" : item.price > 0 ? money(item.price) : "", trip.firstName))}</li>)}</ul>
      </div>}
      {!trip.selection && <div className="cx-screen cx-price-accept"><AcceptButton state={state} /></div>}
      {!trip.selection && state.accepted && <p className="cx-screen" role="status">{copy.accepted}</p>}
    </> : <p>{copy.pricePending}</p>}
    {trip.whatsappChanges && <p className="cx-screen cx-price-message">
      {state.expired ? copy.expired : copy.changesPrompt}{" "}
      <WhatsAppLink href={trip.whatsappChanges}>{state.expired ? copy.freshQuote : copy.messagePlanner(trip.firstName)}</WhatsAppLink>
    </p>}
    {disclosure}
  </section>;
}

function CustomerTermsText({ text, list }: { text: string; list: boolean }) {
  if (list) {
    const items = termRows(text);
    if (items.length > 1) return <ul className="cx-terms-items">{items.map(({ value, index }) => <li key={index}>{value}</li>)}</ul>;
  }
  return text.trim().split(/(?:\r?\n)[\t ]*\r?\n+/).map((paragraph, index) => <p key={index}>{paragraph}</p>);
}

export function TermsBlock({ trip }: { trip: CustomerItinerary }) {
  const [desktop, setDesktop] = useState(false);
  const root = useRef<HTMLElement>(null);
  const authoredContent = trip.proposal.itineraryPresentation === "route-first";
  const routeFirst = isRouteFirst() || authoredContent;
  useEffect(() => {
    if (routeFirst && !authoredContent) return;
    const container = root.current?.closest<HTMLElement>("[data-customer-template]");
    if (!container || !("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(([entry]) => setDesktop(entry.contentRect.width >= 1024));
    observer.observe(container);
    return () => observer.disconnect();
  }, [routeFirst, authoredContent]);
  const authored = trip.selection?.tier?.customerTerms;
  const { inclusions, exclusions, terms } = authored ?? trip.proposal;
  const orderedSections = [
    { id: "included", title: copy.included, content: inclusions },
    { id: "excluded", title: copy.excluded, content: exclusions },
    { id: "booking", title: authoredContent ? "Terms and conditions" : trip.selection ? readyCopy.cancellation : copy.payment,
      content: terms, schedule: !authoredContent && authored?.followsPaymentSchedule },
    ...(visibleCustomTerms(trip.proposal.customTerms) ?? []).map((term) => ({ ...term, schedule: false })),
    ...(authoredContent ? [{ id: "payment", title: "Payment terms", content: trip.proposal.paymentTerms,
      schedule: trip.familyPrices?.status === "ready" && authored?.followsPaymentSchedule }] : []),
  ];
  const sections = authoredContent ? orderedSections.filter(({ content, schedule }) => content?.trim() || schedule) : orderedSections;
  if (!sections.some(({ content, schedule }) => content?.trim() || schedule)) return null;
  const hasLongContent = sections.some(({ content }) => content && isLongTermsText(content));
  return <section ref={root} data-authored={authoredContent || undefined} className={hasLongContent ? "cx-terms cx-terms--long" : "cx-terms"}>
    <h2>{routeFirst || hasLongContent ? "Inclusions & terms" : trip.selection && inclusions?.trim() ? copy.included : copy.terms}</h2>
    <div className="cx-terms-grid">{sections.map(({ id, title, content, schedule }, index) => (content?.trim() || schedule) &&
      <details key={id} open={!hasLongContent && (desktop || index === 0)}><summary>{title}<Icon name="chevron-down" /></summary>
        {schedule && <p>See <a href="#payments">How you'll pay</a> for this option's payment amounts and due dates.</p>}
        {content?.trim() && <CustomerTermsText text={content} list={id === "included" || id === "excluded"} />}</details>)}</div>
  </section>;
}

/** V4 · C planner card: a role label above the name, a larger portrait and contact actions as labelled chips.
 *  V4 · F prints the same card (paper: no page anchor; the chips print as plain text with their icons). */
export function PlannerCardC({ trip, paper = false }: { trip: CustomerItinerary; paper?: boolean }) {
  const { contact, firstName, phone, whatsapp, proposal } = trip;
  const initials = contact?.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
  const email = contact?.email;
  const hasContact = Boolean(whatsapp || phone || email);
  return <section id={paper ? undefined : "your-planner"} className={paper ? "cx-planner cx-planner-c cx-paper" : "cx-planner cx-planner-c"} aria-label={copy.planner}>
    <div className="cx-planner-identity">
      {contact?.photo ? <img className="cx-planner-avatar" src={contact.photo} alt={contact.name} loading="lazy" />
        : initials && <span className="cx-planner-avatar" aria-hidden="true">{initials}</span>}
      <div className="cx-planner-who">
        <p className="cx-planner-role">{copy.planner}</p>
        <h2>{contact?.name || copy.planner}</h2>
        {contact?.languages?.length ? <p className="cx-meta">Speaks {contact.languages.join(", ")}</p> : null}
      </div>
    </div>
    <div className="cx-planner-contact">
      {(paper || !isRouteFirst() || !hasContact) && <p className="cx-planner-intro">
        {hasContact ? contact ? copy.plannerIntro(firstName) : copy.changesHelp : copy.plannerNone}
      </p>}
      {(whatsapp && !trip.selection) || phone || email ? <div className="cx-planner-actions">
        {whatsapp && !trip.selection && <WhatsAppLink filled href={whatsapp}>{copy.whatsapp}</WhatsAppLink>}
        {phone && <a className="cx-planner-chip" href={`tel:${phone.replace(/[^+\d]/g, "")}`}><Icon name="phone" />{phone}</a>}
        {email && <a className="cx-planner-chip" href={`mailto:${email}?subject=${encodeURIComponent(`About my trip: ${proposal.title}`)}`}><Icon name="mail" />{email}</a>}
      </div> : null}
      {contact?.hours && <p className="cx-meta cx-planner-hours"><Icon name="clock" />Usually replies within an hour, {contact.hours}</p>}
    </div>
  </section>;
}

export function PlannerCard({ trip, paper = false }: { trip: CustomerItinerary; paper?: boolean }) {
  if (!paper && isVariantC()) return <PlannerCardC trip={trip} />;
  const { contact, firstName, phone, whatsapp, proposal } = trip;
  const initials = contact?.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
  const email = contact?.email;
  return <section id={paper ? undefined : "your-planner"} className="cx-planner" aria-label={copy.planner}>
    <div className="cx-planner-identity">
      {contact?.photo ? <img className="cx-planner-avatar" src={contact.photo} alt={contact.name} loading="lazy" />
        : initials && <span className="cx-planner-avatar" aria-hidden="true">{initials}</span>}
      <div><h2>{contact?.name || copy.planner}</h2>
        {contact && <p>{copy.planner}</p>}
        {contact?.languages?.length ? <p className="cx-meta">Speaks {contact.languages.join(", ")}</p> : null}
      </div>
    </div>
    <div className="cx-planner-contact">
      {!paper && <p className="cx-screen">{whatsapp || phone || email ? contact ? copy.plannerIntro(firstName) : copy.changesHelp : copy.plannerNone}</p>}
      {!paper && <div className="cx-planner-links cx-screen">
        {whatsapp && !trip.selection && <WhatsAppLink filled href={whatsapp}>{copy.whatsapp}</WhatsAppLink>}
        {(phone || email) && <div className="cx-quiet-contact">
          {phone && <span>{whatsapp && !trip.selection ? "or call " : "Call "}<a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a></span>}
          {email && <a href={`mailto:${email}?subject=${encodeURIComponent(`About my trip: ${proposal.title}`)}`}>{email}</a>}
        </div>}
      </div>}
      {paper && (contact?.whatsapp || phone || email) && <div className="cx-quiet-contact cx-paper">
        {contact?.whatsapp && <span className="cx-whatsapp-print"><WhatsAppMark />WhatsApp {formatPlannerPhone(contact.whatsapp)}</span>}
        {phone && <span>Call {phone}</span>}
        {email && <span>Email {email}</span>}
      </div>}
      {!paper && contact?.hours && <p className="cx-meta cx-screen">Usually replies within an hour, {contact.hours}</p>}
    </div>
  </section>;
}

export function CreditList({ credits }: Pick<CustomerItinerary, "credits">) {
  return <ul>{credits.map(({ src, label, author, source, license, licenseUrl }) => <li key={src}>
    {source ? <a href={source}>{label}</a> : label} · {author}{license && <> · {licenseUrl ? <a href={licenseUrl}>{license}</a> : license}</>}
  </li>)}</ul>;
}

export function ImageSourcesLink({ trip }: { trip: CustomerItinerary }) {
  if (!trip.credits.length) return null;
  const origin = trip.onlineUrl ? new URL(trip.onlineUrl, location.href).origin : location.origin;
  const url = new URL(`${import.meta.env.BASE_URL}proposal.html?imageSources=1`, origin);
  return <a href={url.href} target="_blank" rel="noopener">Image sources</a>;
}

export function CustomerFooter({ trip }: { trip: CustomerItinerary }) {
  const { kit, credits } = trip;
  return <footer className="cx-footer">
    <div className="cx-footer-signoff">
      <BrandLogo trip={trip} />
      {(kit.website || kit.helpline) && <p>
        {kit.website && <a href={kit.website}>{kit.website.replace(/^https?:\/\//i, "")}</a>}
        {kit.website && kit.helpline && <span aria-hidden="true"> · </span>}
        {kit.helpline && <a href={`tel:${kit.helpline.replace(/[^+\d]/g, "")}`}>{kit.helpline}</a>}
      </p>}
    </div>
    <p>{trip.weatherNote}{trip.days.some(({ weather }) => weather?.forecastDate) && <> Forecast data by <a href="https://open-meteo.com/">Open-Meteo</a>.</>}</p>
    {trip.proposal.itineraryPresentation === "route-first" ? credits.length > 0 && <p><ImageSourcesLink trip={trip} /></p>
      : credits.length > 0 && <details className="cx-credits"><summary>{copy.credits}</summary>
      <CreditList credits={credits} />
    </details>}
  </footer>;
}
