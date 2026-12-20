import type { HTMLAttributes } from "react";
import { EnumLabel, type EnumLabelSize } from "../EnumLabel/EnumLabel";
import { SERVICE_TYPES, type ServiceType } from "../serviceTypes";

export type ServiceTypeSize = EnumLabelSize;

export interface ServiceTypeLabelProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  type: ServiceType;
  /** `sm` for table cells (14px icon, 12.5px label); `md` elsewhere (16px icon, 13.5px label). Default `md`. */
  size?: ServiceTypeSize;
}

/** A service type as its canonical icon + label. Never renders the icon alone. */
export function ServiceTypeLabel({ type, ...rest }: ServiceTypeLabelProps) {
  const meta = SERVICE_TYPES[type];
  return <EnumLabel icon={meta.icon} label={meta.label} data-service-type={type} {...rest} />;
}
