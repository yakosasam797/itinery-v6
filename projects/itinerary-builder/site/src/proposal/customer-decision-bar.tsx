import { Icon, Money, TextLink } from "@paryatech/ui";
import type { ReactNode } from "react";

export function CustomerDecisionBar({ total, contactId, children }: {
  total?: number;
  contactId?: string;
  children?: ReactNode;
}) {
  if (!children) return null;
  return (
    <div className="customer-trip__decision">
      <div className="customer-trip__decision-inner">
        {total !== undefined && <div className="customer-trip__decision-price">
          <span>Trip total</span>
          <Money value={total} size="lg" />
        </div>}
        <div className="customer-trip__responses">
          {contactId && <TextLink href={"#" + contactId} className="customer-trip__anchor">
            <Icon name="phone" size="sm" />Contact planner
          </TextLink>}
          {children}
        </div>
      </div>
    </div>
  );
}
