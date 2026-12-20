import type { HTMLAttributes } from "react";
import { cx } from "../../utils/cx";
import { DOCUMENT_TYPES, type DocumentType } from "../documentTypes";

export interface DocumentTypeTileProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  type: DocumentType;
  /** `md` 32px (lists, cards; default) · `lg` 40px (DataTable media — EntityCell `media={{ documentType }}` uses this). */
  size?: "md" | "lg";
}

/**
 * 32×32 (or 40×40) mono code tile (PASS, VISA, GST…) leading a document row. Exposed to
 * assistive tech as an image named by the full document type.
 */
export function DocumentTypeTile({ type, size = "md", className, ...rest }: DocumentTypeTileProps) {
  const meta = DOCUMENT_TYPES[type];
  return (
    <span
      className={cx("pt-document-tile", size === "lg" && "pt-document-tile--lg", className)}
      role="img"
      aria-label={meta.label}
      title={meta.label}
      data-document-type={type}
      {...rest}
    >
      {meta.code}
    </span>
  );
}
