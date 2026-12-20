import { createFormatters } from "@paryatech/format";

const format = createFormatters();
const CIVIL = /^\d{4}-\d{2}-\d{2}$/;
const OFFSET = /T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Private card presentation; civil dates and malformed instants keep DateText fallback. */
export function formatCardAge(value: string, today?: string, formatTimestamp?: (value: string) => string): { short: string; full: string } | null {
  if (!OFFSET.test(value)) return null;
  const reference = today == null ? new Date() : new Date(CIVIL.test(today) ? `${today}T12:00:00+05:30` : today);
  const instant = new Date(value);
  if (!Number.isFinite(reference.getTime()) || !Number.isFinite(instant.getTime())) return null;
  let full: string;
  try {
    let absolute = format.dateTime(value);
    try { absolute = formatTimestamp?.(value) ?? absolute; } catch { /* Keep the validated DS fallback. */ }
    full = `${absolute} · ${format.relativeTime(value, reference)}`;
  } catch { return null; }
  const elapsed = reference.getTime() - instant.getTime();
  const absolute = Math.abs(elapsed);
  if (absolute < 60_000) return { short: "Just now", full };
  const [count, unit] = absolute < 3_600_000 ? [Math.floor(absolute / 60_000), "m"] : absolute < 86_400_000 ? [Math.floor(absolute / 3_600_000), "h"] : [Math.floor(absolute / 86_400_000), "d"];
  const label = `${format.number(count)}${unit}`;
  return { short: elapsed < 0 ? `in ${label}` : `${label} ago`, full };
}

/** Optional absolute copy for civil dates and the unchanged long-relative rich/compact fallback. */
export function formatCardTimestamp(value: string, today: string | undefined, formatTimestamp: (value: string) => string): { text: string; full: string } | null {
  const civil = CIVIL.test(value);
  if (!civil && !OFFSET.test(value)) return null;
  try {
    let absolute = civil ? format.date(value) : format.dateTime(value);
    try { absolute = formatTimestamp(value); } catch { /* Keep the validated DS fallback. */ }
    if (civil) return { text: absolute, full: absolute };
    const reference = today == null ? new Date() : new Date(CIVIL.test(today) ? `${today}T12:00:00+05:30` : today);
    const relative = format.relativeTime(value, reference);
    return { text: relative, full: `${absolute} · ${relative}` };
  } catch { return null; }
}
