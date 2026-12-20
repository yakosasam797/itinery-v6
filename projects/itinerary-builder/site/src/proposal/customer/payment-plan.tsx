import { useId, type ReactNode } from "react";
import { Icon } from "@paryatech/ui";
import type { CustomerPaymentPlan } from "../v4b/contracts";
import { paymentCopy } from "./customer-copy";
import { money } from "./customer-itinerary";
import { isVariantE } from "../variant";
import { PaymentPlanE, type PaymentFamilies } from "./payment-plan-e";

type Payer = CustomerPaymentPlan["payers"][number];

export function Timeline({ payer, perFamily, visible, accepted, totalLabel, totalNote, children }: {
  payer: Payer; perFamily: boolean; visible: boolean; accepted: boolean;
  /** V4 · E: the total row's label and the line under it (default: the B wording). */
  totalLabel?: string; totalNote?: string; children?: ReactNode;
}) {
  return <article className="cx-b-payment-card" data-family={payer.familyId} data-picked={visible || undefined}>
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h3>{payer.name}</h3>
    <ol className="cx-b-payment-steps" data-accepted={accepted || undefined}>{payer.steps.map((step, index) => <li key={index}>
      <div className="cx-b-payment-label"><strong>{step.label}</strong>
        <data value={step.pays}>{money(step.pays)}</data></div>
      <p>{[step.percentLabel, step.dueText].filter(Boolean).join(" · ")}</p>
      {step.tcs > 0 && <p>{money(step.amount)} + {money(step.tcs)} TCS</p>}
    </li>)}</ol>
    <div className="cx-b-payment-total">
      <strong>{totalLabel ?? (perFamily ? paymentCopy.familyTotal(payer.name) : paymentCopy.yourTotal)}</strong>
      <data value={payer.pays}>{money(payer.pays)}</data>
      {payer.tcs > 0 && <p>{totalNote ?? paymentCopy.tripShare(money(payer.total), money(payer.tcs))}</p>}
    </div>
    {children}
  </article>;
}

export interface PaymentPlanProps {
  plan: CustomerPaymentPlan | undefined;
  planner: string;
  familyId?: string;
  onSelect: (family: string) => void;
  acceptedDate?: string;
  /** V4 · E: the families and their shares; payment is for the whole trip, so only a link to the shares shows. */
  split?: PaymentFamilies;
}

export function PaymentPlan(props: PaymentPlanProps) {
  return isVariantE() && props.plan?.billing !== "per-family" ? <PaymentPlanE {...props} /> : <PaymentPlanB {...props} />;
}

function PaymentPlanB({ plan, planner, familyId, onSelect, acceptedDate }: PaymentPlanProps) {
  const name = useId();
  const payers = plan?.payers ?? [];
  const perFamily = plan?.billing === "per-family" && payers.length > 1;
  const selected = payers.find((payer) => payer.familyId === familyId) ?? payers[0];
  const count = selected?.steps.length ?? 0;
  const ordered = selected ? [selected, ...payers.filter((payer) => payer !== selected)] : [];
  return <section id="payments" className="cx-b-payments cx-section cx-bound" aria-labelledby="cx-payments-heading">
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2 id="cx-payments-heading">{paymentCopy.title}</h2>
    <p className="cx-b-lede">{acceptedDate ? paymentCopy.ledeAccepted(acceptedDate) : count === 0 ? paymentCopy.pending(planner)
      : perFamily ? paymentCopy.ledeFamilies(count) : paymentCopy.lede(count)}</p>
    {perFamily && <div className="cx-b-family-picker cx-screen" role="radiogroup" aria-label="Payment family" data-many={payers.length > 2 || undefined}>
      {payers.map((payer) => <label className="cx-b-family-choice" key={payer.familyId}>
        {/* paryatech-ignore-next-line no-native-control -- Native radios provide keyboard selection in the agency-branded customer document. */}
        <input className="cx-visually-hidden" type="radio" name={name} value={payer.familyId}
          checked={selected === payer} onChange={() => onSelect(payer.familyId)} />
        <span>{payer.name}</span>
      </label>)}
    </div>}
    {ordered.length > 0 && <>
      <div className="cx-b-payment-cards" data-payers={ordered.length}>
        {ordered.map((payer) => <Timeline key={payer.familyId} payer={payer} perFamily={perFamily} visible={payer === selected} accepted={Boolean(acceptedDate)} />)}
      </div>
      <p className="cx-b-payment-foot"><Icon name="info" size="sm" />{paymentCopy.noPayHere(planner)}</p>
    </>}
  </section>;
}
