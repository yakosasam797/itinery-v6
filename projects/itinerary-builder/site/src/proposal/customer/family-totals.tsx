import { Icon } from "@paryatech/ui";
import type { BillingMode, CustomerFamilyView, CustomerTierView } from "../v4b/contracts";
import { familyCopy, paymentSplitCopy } from "./customer-copy";
import { money } from "./customer-itinerary";
import { isVariantE } from "../variant";
import "./family-totals-e.css";

export function FamilyTotals({ families, shares, billing, lead, planner, fixed }: {
  families: CustomerFamilyView[];
  shares: CustomerTierView["priceBreakdown"]["familyShares"];
  billing?: BillingMode;
  lead: string;
  planner: string;
  fixed?: boolean;
  /** TCS on each family's share, when each family pays its own share (never on E: payment is for the whole trip). */
  tcsByFamily?: Record<string, number>;
}) {
  if (families.length < 2) return null;
  if (!shares?.length) return fixed ? <p className="cx-b-family-note">{familyCopy.fixed(planner)}</p> : null;
  // V4 · E: each family's price and the trip price they add up to. Information only: the trip is paid as one.
  const e = isVariantE() && billing !== "per-family";
  const shown = families.flatMap((family) => shares.find(({ familyId }) => familyId === family.id) ?? []);
  const together = shown.reduce((sum, { total }) => sum + total, 0);
  return <div className="cx-b-family-totals" data-e={e || undefined}>
    <strong className="cx-b-when">{e ? familyCopy.eachPrice : familyCopy.split}</strong>
    <dl>{families.map((family) => {
      const share = shares.find(({ familyId }) => familyId === family.id);
      if (!share) return null;
      return <div key={family.id}>
        <dt>{family.name}<span>{family.people}</span></dt>
        <dd><data value={share.total}>{money(share.total)}</data></dd>
      </div>;
    })}
    {e && shown.length > 1 && <div className="cx-e-family-together">
      <dt>{familyCopy.together}</dt><dd><data value={together}>{money(together)}</data></dd>
    </div>}</dl>
    <p className="cx-b-family-note">{e ? paymentSplitCopy.sharesNote : billing === "per-family" ? familyCopy.perFamily : familyCopy.leadPays(lead.split(" ")[0])}{" "}
      <a className="cx-screen" href="#payments">{familyCopy.how}<Icon name="arrow-down" size="sm" /></a></p>
  </div>;
}
