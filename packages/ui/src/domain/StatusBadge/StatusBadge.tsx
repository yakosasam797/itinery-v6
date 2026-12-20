import { StatusChip, type StatusChipProps } from "../../primitives";
import { statusMeta, type StatusDomain, type StatusKey } from "../status";

export interface StatusBadgeProps<D extends StatusDomain = StatusDomain>
  extends Omit<StatusChipProps, "tone" | "children"> {
  /** Which vocabulary the status belongs to. */
  domain: D;
  /** Status key (kebab-case, any casing accepted). Unknown values render sentence-cased and neutral. */
  status: StatusKey<D> | (string & {});
}

/**
 * A domain status rendered as a `StatusChip` with the canonical label and tone
 * from `STATUS_MAP`. Use this — never pick a status colour by hand.
 */
export function StatusBadge<D extends StatusDomain>({ domain, status, ...rest }: StatusBadgeProps<D>) {
  const meta = statusMeta(domain, status);
  return (
    <StatusChip tone={meta.tone} data-status-domain={domain} data-status={status} {...rest}>
      {meta.label}
    </StatusChip>
  );
}
