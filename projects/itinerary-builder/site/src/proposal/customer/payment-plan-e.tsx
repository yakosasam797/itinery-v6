import { Icon } from "@paryatech/ui";
import type { CustomerFamilyView, FamilyShare } from "../v4b/contracts";
import { paymentCopy, paymentSplitCopy } from "./customer-copy";
import { money } from "./customer-itinerary";
import { Timeline, type PaymentPlanProps } from "./payment-plan";
import { wholeTripPayer } from "./payment-split-e";
import "./payment-plan-e.css";

// V4 · E only: "How you'll pay" is one schedule for the whole trip. The customer does not pay per family; each
// family's share is only a price breakdown, shown in "Your trip price". B, C and D keep PaymentPlanB.

export interface PaymentFamilies {
  families: CustomerFamilyView[];
  shares?: FamilyShare[];
  lead: string;
}

export function PaymentPlanE({ plan, planner, acceptedDate, split }: PaymentPlanProps) {
  const families = (split?.families.length ?? 0) > 1 && Boolean(split?.shares?.length);
  const trip = wholeTripPayer(plan?.payers ?? [], families ? paymentSplitCopy.tripHeading : plan?.payers[0]?.name ?? paymentSplitCopy.tripHeading);
  const count = trip?.steps.length ?? 0;
  const lede = acceptedDate ? paymentCopy.ledeAccepted(acceptedDate) : count === 0 ? paymentCopy.pending(planner) : paymentCopy.lede(count);
  return <section id="payments" className="cx-b-payments cx-e-payments cx-section cx-bound" aria-labelledby="cx-payments-heading">
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2 id="cx-payments-heading">{paymentCopy.title}</h2>
    <p className="cx-b-lede">{lede}</p>
    {trip && count > 0 && <div className="cx-b-payment-cards" data-payers={1}>
      <Timeline payer={trip} perFamily={false} visible accepted={Boolean(acceptedDate)}
        totalLabel={families ? paymentSplitCopy.tripTotal : undefined}
        totalNote={paymentSplitCopy.tripTcs(money(trip.total), money(trip.tcs))}>
        {families && <p className="cx-e-payment-shares-link cx-screen">
          <a href="#trip-price">{paymentSplitCopy.sharesLink}<Icon name="arrow-up" size="sm" /></a></p>}
      </Timeline>
    </div>}
    {count > 0 && <p className="cx-b-payment-foot"><Icon name="info" size="sm" />{paymentCopy.noPayHere(planner)}</p>}
  </section>;
}
