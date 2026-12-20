/** V4 · G hotel status chip, shared by the itinerary row and the stay record page. */
import { StatusChip } from "@paryatech/ui";
import { statusMeta, type GStayRecord } from "./stay-record";

export function GStayStatusChip({ record, size = "sm" }: { record: Pick<GStayRecord, "status">; size?: "sm" | "md" }) {
  const meta = statusMeta(record.status);
  return <StatusChip size={size} tone={meta.tone}>{meta.label}</StatusChip>;
}
