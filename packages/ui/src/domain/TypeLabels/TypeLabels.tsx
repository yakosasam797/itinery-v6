import type { HTMLAttributes } from "react";
import { EnumLabel, type EnumLabelSize } from "../EnumLabel/EnumLabel";
import { CUSTOMER_TYPES, type CustomerType } from "../customerTypes";
import { QUERY_TYPES, type QueryType } from "../queryTypes";
import { VENDOR_TYPES, type VendorType } from "../vendorTypes";

type LabelBaseProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** `sm` in table cells, `md` elsewhere. Default `md`. */
  size?: EnumLabelSize;
};

export interface VendorTypeLabelProps extends LabelBaseProps { type: VendorType }
export interface CustomerTypeLabelProps extends LabelBaseProps { type: CustomerType }
export interface QueryTypeLabelProps extends LabelBaseProps { type: QueryType }

/** A vendor type (DMC, Wholesaler…) as its canonical icon + label. */
export function VendorTypeLabel({ type, ...rest }: VendorTypeLabelProps) {
  const meta = VENDOR_TYPES[type];
  return <EnumLabel icon={meta.icon} label={meta.label} data-vendor-type={type} {...rest} />;
}

/** A customer type (B2C, B2B agent…) as its canonical icon + label. */
export function CustomerTypeLabel({ type, ...rest }: CustomerTypeLabelProps) {
  const meta = CUSTOMER_TYPES[type];
  return <EnumLabel icon={meta.icon} label={meta.label} data-customer-type={type} {...rest} />;
}

/** A query type (Trip, Flight…) as its canonical icon + label. */
export function QueryTypeLabel({ type, ...rest }: QueryTypeLabelProps) {
  const meta = QUERY_TYPES[type];
  return <EnumLabel icon={meta.icon} label={meta.label} data-query-type={type} {...rest} />;
}
