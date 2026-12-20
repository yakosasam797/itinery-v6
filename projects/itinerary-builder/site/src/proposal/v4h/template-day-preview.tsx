// V4 · H: one day rendered with the proposal's customer template, using the template's own day component,
// so the day editor shows exactly what the customer gets.
import type { ReactNode } from "react";
import { BrandFonts } from "../../brand/brand-fonts";
import { resolveBrandTheme } from "../../brand/brand-theme";
import type { CustomerDay, CustomerItinerary } from "../customer/customer-itinerary";
import { customerPreviewLayout, type CustomerPreviewLayout } from "../customer-preview-layouts";
import { HeritageDay } from "../heritage-atlas";
import { BaliDay } from "../journey-bali";
import { RajasthanDay } from "../journey-rajasthan";
import { TripGuideDay } from "../trip-guide";
import "../customer/customer.css";
import "../customer/v4b-customer.css";

const weights: Record<CustomerPreviewLayout, 500 | 600> = {
  "trip-guide": 600, "heritage-atlas": 500, "journey-rajasthan": 600, "journey-bali": 500,
};
const noop = () => undefined;

export function TemplateDayPreview({ trip, day, layout }: { trip: CustomerItinerary; day: CustomerDay; layout: CustomerPreviewLayout }) {
  const canonical = customerPreviewLayout(layout);
  const kit = trip.kit;
  const { variables } = resolveBrandTheme(kit);
  const weight = weights[canonical];
  variables["--cx-templated-weight"] = String(kit.fonts?.display?.weight ?? (kit.fonts?.display ? weight : 700));
  let content: ReactNode;
  if (canonical === "heritage-atlas") content = <section className="cx-bound cx-section cx-ledger"><HeritageDay trip={trip} day={day} open={noop} /></section>;
  else if (canonical === "journey-rajasthan") content = <section className="cx-bound cx-section cx-rajasthan-days"><RajasthanDay trip={trip} day={day} open={noop} /></section>;
  else if (canonical === "journey-bali") content = <div className="cx-bali-flow"><section className="cx-bali-days cx-bound cx-section">
    <div className="cx-bali-day-grid" data-list><BaliDay trip={trip} day={day} open={noop} list count={trip.days.length} /></div>
  </section></div>;
  else content = <section className="cx-guide-itinerary cx-bound cx-section"><div className="cx-guide-layout"><div className="cx-guide-days">
    <TripGuideDay trip={trip} day={day} open={noop} />
  </div></div></section>;
  return <article className="cx-itinerary h-template-day" data-customer-template={canonical} data-theme="light" lang="en"
    data-customer-variant="B" style={variables} inert>
    <BrandFonts kit={kit} preloadWeight={weight} />
    {content}
  </article>;
}
