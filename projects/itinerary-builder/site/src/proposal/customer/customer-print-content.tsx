import qrCode from "qrcode-generator";
import { formatPlannerPhone } from "../customer-contact";
import { copy, readyCopy } from "./customer-copy";
import type { CustomerItinerary } from "./customer-itinerary";
import { BrandLogo, CreditList, ImageSourcesLink, PlannerCard, PlannerCardC } from "./customer-sections";
import { isVariantF } from "../variant";

export function PrintOption({ name, count }: { name: string; count: number }) {
  return <p className="cx-paper cx-b-print-option"><strong>Option: {name}</strong> · one of {count} options. <a href="#print-options">See Compare your options.</a></p>;
}

export function PrintReady({ trip, accepted, expired }: { trip: CustomerItinerary; accepted?: boolean; expired?: boolean }) {
  const phone = trip.contact?.whatsapp && formatPlannerPhone(trip.contact.whatsapp);
  return <section className="cx-paper cx-b-print-ready" aria-label={readyCopy.title}>
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2>{accepted ? readyCopy.accepted : expired ? readyCopy.expired : readyCopy.title}</h2>
    <p>{accepted ? readyCopy.acceptedLede(trip.leadName || "Your lead traveller", trip.firstName, trip.optionName, trip.acceptedDate)
      : <>
        {expired ? "For a fresh quote, " : "To accept, "}
        {phone ? <>reply to {trip.firstName} on WhatsApp at {phone}{trip.onlineUrl ? ", or " : "."}</> : null}
        {trip.onlineUrl && <>open your online proposal at <a href={trip.onlineUrl}>{trip.onlineUrl}</a>.</>}
        {!phone && !trip.onlineUrl && <>contact {trip.firstName}.</>}
      </>}</p>
  </section>;
}

function QrCode({ value }: { value: string }) {
  const qr = qrCode(0, "M");
  qr.addData(value);
  qr.make();
  const size = qr.getModuleCount();
  const rows: string[] = [];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (qr.isDark(row, column)) rows.push(`M${column + 4},${row + 4}h1v1h-1z`);
    }
  }
  return <svg className="cx-qr" viewBox={`0 0 ${size + 8} ${size + 8}`} role="img" aria-label={copy.online}
    shapeRendering="crispEdges" data-qr={value}>
    <rect width="100%" height="100%" fill="var(--cx-surface)" />
    <path fill="var(--cx-ink)" d={rows.join("")} />
  </svg>;
}

export function PrintOnlineLink({ trip }: { trip: CustomerItinerary }) {
  if (!trip.onlineUrl) return null;
  return <div className="cx-paper cx-print-online">
    <a href={trip.onlineUrl}><QrCode value={trip.onlineUrl} />{copy.online}</a>
  </div>;
}

export function PrintSignoff({ trip }: { trip: CustomerItinerary }) {
  if (isVariantF()) return <PrintSignoffF trip={trip} />;
  const midpoint = Math.ceil(trip.credits.length / 2);
  return <section className="cx-paper cx-print-signoff" aria-label="Planner and credits">
    <div className="cx-print-planner">
      <PlannerCard trip={trip} paper />
      <div className="cx-print-logo"><BrandLogo trip={trip} /></div>
      <PrintOnlineLink trip={trip} />
    </div>
    <p className="cx-print-climate">{[trip.weatherNote, ...trip.sources].join(" ")}</p>
    {trip.credits.length > 0 && <div className="cx-print-credits">
      <p><strong>{copy.credits}</strong></p>
      <CreditList credits={trip.credits.slice(0, midpoint)} />
      {trip.credits.length > 1 && <CreditList credits={trip.credits.slice(midpoint)} />}
    </div>}
  </section>;
}

/** V4 · F sign-off: the screen's closing on paper. The planner card as on screen, the agency logo and line under it
 *  with the small "Open your itinerary online" QR at its right, the weather note, then sources and credits in small print. */
function PrintSignoffF({ trip }: { trip: CustomerItinerary }) {
  const { kit } = trip;
  const midpoint = Math.ceil(trip.credits.length / 2);
  return <section className="cx-paper cx-print-signoff cx-f-signoff" aria-label="Planner and credits">
    <div className="cx-f-signoff-main">
      <PlannerCardC trip={trip} paper />
      <div className="cx-f-agency">
        <div className="cx-footer-signoff">
          <BrandLogo trip={trip} />
          {(kit.website || kit.helpline) && <p>
            {kit.website && <a href={kit.website}>{kit.website.replace(/^https?:\/\//i, "")}</a>}
            {kit.website && kit.helpline && <span aria-hidden="true"> · </span>}
            {kit.helpline && <a href={`tel:${kit.helpline.replace(/[^+\d]/g, "")}`}>{kit.helpline}</a>}
          </p>}
        </div>
        <PrintOnlineLink trip={trip} />
      </div>
      <p className="cx-f-weather">{trip.weatherNote}</p>
    </div>
    {(trip.sources.length > 0 || trip.credits.length > 0) && <div className="cx-print-credits">
      {trip.sources.length > 0 && <p className="cx-print-climate">{trip.sources.join(" ")}</p>}
      {trip.proposal.itineraryPresentation === "route-first" ? trip.credits.length > 0 && <p><ImageSourcesLink trip={trip} /></p>
        : trip.credits.length > 0 && <>
        <p><strong>{copy.credits}</strong></p>
        <CreditList credits={trip.credits.slice(0, midpoint)} />
        {trip.credits.length > 1 && <CreditList credits={trip.credits.slice(midpoint)} />}
      </>}
    </div>}
  </section>;
}

function cssString(value: string) {
  return `"${value.replace(/[\\"<>\n\r\f]/g, (letter) => `\\${letter.codePointAt(0)!.toString(16)} `)}"`;
}

export function PrintPageBrand({ trip, paper }: { trip: CustomerItinerary; paper: string }) {
  const footer = cssString(trip.kit.agencyName);
  // V4 · F: one quiet running footer, "agency · trip title" on the left; the page counter lives in customer-a4-f.css.
  // The cover (first page) has none; this rule repeats :first because this sheet comes after customer-a4-f.css.
  if (trip.selection && isVariantF()) return <style media="print">{`html:has(.cx-itinerary) { --cx-print-paper: ${paper}; }
  @page cx-f-a4 { @bottom-left { content: ${cssString([trip.kit.agencyName, trip.proposal.title].filter(Boolean).join("  ·  "))}; } }
  @page cx-f-a4:first { @bottom-left { content: none; } }`}</style>;
  if (trip.selection) return <style media="print">{`html:has(.cx-itinerary) { --cx-print-paper: ${paper}; }
  @page cx-b-a4 { @bottom-left { content: ${footer}; vertical-align: top; padding-top: 4mm; font: 9pt system-ui; } }
  @page cx-b-a4:first { @bottom-left { content: none; } }`}</style>;
  return <style media="print">{`html:has(.cx-itinerary) { --cx-print-paper: ${paper}; }
  @page cx-a4 {
    @bottom-left { content: ${footer}; margin-top: -9mm; vertical-align: top; font: 9pt system-ui;
      padding-left: 14mm; }
  }
  @page cx-a4:first { @bottom-left { content: none; } }`}</style>;
}
