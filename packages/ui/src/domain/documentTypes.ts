import type { IconName } from "../icons";

/**
 * Document kinds tracked in the document vault: traveller / booking documents and
 * vendor compliance documents (GST, agreement, trade licence, cancelled cheque, MSME, insurance).
 */
export type DocumentType =
  | "passport" | "visa" | "pan" | "aadhaar" | "photo"
  | "insurance" | "ticket" | "voucher" | "invoice"
  | "gst-certificate" | "agreement" | "trade-licence" | "cancelled-cheque" | "msme"
  | "other";

export interface DocumentTypeMeta {
  label: string;
  icon: IconName;
  /** Short uppercase mono code shown in `DocumentTypeTile` (≤ 4 characters). */
  code: string;
}

export const DOCUMENT_TYPES: Record<DocumentType, DocumentTypeMeta> = {
  passport: { label: "Passport", icon: "passport", code: "PASS" },
  visa: { label: "Visa", icon: "id-card", code: "VISA" },
  pan: { label: "PAN card", icon: "credit-card", code: "PAN" },
  aadhaar: { label: "Aadhaar", icon: "fingerprint", code: "AADH" },
  photo: { label: "Photo", icon: "image", code: "PHOT" },
  insurance: { label: "Insurance", icon: "shield-check", code: "INSU" },
  ticket: { label: "Ticket", icon: "ticket", code: "TKT" },
  voucher: { label: "Voucher", icon: "file-check", code: "VCHR" },
  invoice: { label: "Invoice", icon: "invoice", code: "INV" },
  // Vendor compliance
  "gst-certificate": { label: "GST certificate", icon: "percent", code: "GST" },
  agreement: { label: "Agreement", icon: "handshake", code: "AGMT" },
  "trade-licence": { label: "Trade licence", icon: "store", code: "TL" },
  "cancelled-cheque": { label: "Cancelled cheque", icon: "landmark", code: "CHQ" },
  msme: { label: "MSME certificate", icon: "building", code: "MSME" },
  other: { label: "Other document", icon: "file", code: "DOC" },
};

export const DOCUMENT_TYPE_IDS = Object.keys(DOCUMENT_TYPES) as DocumentType[];
