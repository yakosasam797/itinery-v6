// Barrel for the domain area: the travel vocabulary shared by every Paryatech product.
export { SERVICE_TYPES, SERVICE_TYPE_IDS, isServiceType } from "./serviceTypes";
export type { ServiceType, ServiceTypeMeta } from "./serviceTypes";
export { EnumLabel } from "./EnumLabel/EnumLabel";
export type { EnumLabelProps, EnumLabelSize } from "./EnumLabel/EnumLabel";
export { ServiceTypeLabel } from "./ServiceTypeLabel/ServiceTypeLabel";
export type { ServiceTypeLabelProps, ServiceTypeSize } from "./ServiceTypeLabel/ServiceTypeLabel";
export { ServiceTypeList } from "./ServiceTypeList/ServiceTypeList";
export type { ServiceTypeListProps } from "./ServiceTypeList/ServiceTypeList";

export { VENDOR_TYPES, VENDOR_TYPE_IDS } from "./vendorTypes";
export type { VendorType, VendorTypeMeta } from "./vendorTypes";
export {
  CUSTOMER_TYPES, CUSTOMER_TYPE_IDS, CUSTOMER_TIERS, CUSTOMER_TIER_IDS,
  IMPORTANT_DATE_TYPES, IMPORTANT_DATE_TYPE_IDS,
} from "./customerTypes";
export type {
  CustomerType, CustomerTypeMeta, CustomerTier, CustomerTierMeta, ImportantDateType, ImportantDateTypeMeta,
} from "./customerTypes";
export { QUERY_TYPES, QUERY_TYPE_IDS } from "./queryTypes";
export type { QueryType, QueryTypeMeta } from "./queryTypes";
export { DOCUMENT_TYPES, DOCUMENT_TYPE_IDS } from "./documentTypes";
export type { DocumentType, DocumentTypeMeta } from "./documentTypes";
export { VendorTypeLabel, CustomerTypeLabel, QueryTypeLabel } from "./TypeLabels/TypeLabels";
export type { VendorTypeLabelProps, CustomerTypeLabelProps, QueryTypeLabelProps } from "./TypeLabels/TypeLabels";
export { TierBadge } from "./TierBadge/TierBadge";
export type { TierBadgeProps, TierBadgeColor } from "./TierBadge/TierBadge";
export { DocumentTypeTile } from "./DocumentTypeTile/DocumentTypeTile";
export type { DocumentTypeTileProps } from "./DocumentTypeTile/DocumentTypeTile";

export { STATUS_MAP, STATUS_DOMAINS, statusMeta, normalizeStatusKey } from "./status";
export type { StatusDomain, StatusMeta, StatusKey } from "./status";
export { StatusBadge } from "./StatusBadge/StatusBadge";
export type { StatusBadgeProps } from "./StatusBadge/StatusBadge";

export { PARYATECH_NAV, paryatechNav } from "./nav";
export type { ParyatechNavGroup, ParyatechNavItem, ParyatechNavId, ParyatechNavOptions } from "./nav";
export { CustomerTierDialog } from "./CustomerTierDialog/CustomerTierDialog";
export type { CustomerTierDialogProps, CustomerTierSelection } from "./CustomerTierDialog/CustomerTierDialog";
