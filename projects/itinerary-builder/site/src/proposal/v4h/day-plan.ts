// V4 · H day model helpers: the day editor's fields map 1:1 to what every customer template renders for a day
// (title, place, intro, timed plan lines, gallery, tonight's stay). Pure functions, shared by the builder and
// the customer document.
import type { DayMedia } from "../customer/customer-data";
import { migratedDayMedia, publicMediaUrl } from "../customer/customer-data";
import type { DayPlanItem, PlannerDay } from "../direction-model";
import type { Service } from "../model";

export const maxDayPhotos = 10;

const isTransportType = (type: string) => type === "Transfer" || type === "Flight" || type === "Train" || type === "Ferry";
/** Services a customer reads in the day plan: everything except stays and transport, which have their own sections. */
export const isPlanService = ({ type }: Pick<Service, "type">) => type !== "Stay" && !isTransportType(type);

const timeLine = /^(\d{1,2})[:.](\d{2})\s*(am|pm)?\b\s*(?:[-–—·:]\s*)?(.*)$/i;

/** "4.30 pm" → "16:30". Returns "" for anything that is not a clock time. */
export function normaliseTime(hours: string, minutes: string, meridiem?: string) {
  let h = Number(hours);
  const m = Number(minutes);
  if (!Number.isInteger(h) || !Number.isInteger(m) || m > 59) return "";
  if (meridiem) {
    if (h < 1 || h > 12) return "";
    h = (h % 12) + (meridiem.toLowerCase() === "pm" ? 12 : 0);
  }
  if (h > 23) return "";
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

let sequence = 0;
export const planId = () => `plan-${Date.now().toString(36)}-${(sequence++).toString(36)}`;

/**
 * Splits a free-text day description into an intro and timed plan lines. A line that starts with a clock time
 * ("16:00", "9.30 am — Ropeway") opens a plan line; its title is the rest of that line or the next line, and the
 * lines after it (until the next time) are its short description. Text before the first time is the intro.
 * Text with no time stays untouched as the intro (`parsed: false`), so nothing is lost.
 */
export function parsePlanText(text: string, makeId = planId): { intro: string; items: DayPlanItem[]; parsed: boolean } {
  const lines = (text ?? "").split(/\r?\n/).map((line) => line.trim());
  const first = lines.findIndex((line) => timeLine.test(line) && Boolean(matchTime(line)));
  if (first < 0) return { intro: (text ?? "").trim(), items: [], parsed: false };
  const intro = joinParagraphs(lines.slice(0, first));
  const items: DayPlanItem[] = [];
  let current: { time: string; title: string; rest: string[] } | null = null;
  const flush = () => {
    if (!current) return;
    const [title = "", ...rest] = current.title ? [current.title, ...current.rest] : current.rest.filter(Boolean);
    items.push({ id: makeId(), time: current.time, title, description: rest.filter(Boolean).join(" ") });
  };
  for (const line of lines.slice(first)) {
    const time = matchTime(line);
    if (time) {
      flush();
      current = { time: time.time, title: time.rest, rest: [] };
    } else if (current) current.rest.push(line);
  }
  flush();
  return { intro, items, parsed: true };
}

function matchTime(line: string) {
  const match = line.match(timeLine);
  if (!match) return null;
  const time = normaliseTime(match[1], match[2], match[3]);
  return time ? { time, rest: match[4].trim() } : null;
}

function joinParagraphs(lines: string[]) {
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export interface DayDraft {
  title: string;
  location: string;
  intro: string;
  plan: DayPlanItem[];
  photos: DayMedia[];
  /** The day's services; plan lines linked to an activity edit its time, title and description here. */
  services: Service[];
  /** True when an old free-text description was split into intro + plan lines on opening. */
  migrated: boolean;
}

/** The editor's starting point for a day: existing plan lines, or the old description split into intro + lines. */
export function dayDraftFrom(day: PlannerDay, makeId = planId): DayDraft {
  const services = day.services.map((service) => ({ ...service }));
  const parsed = day.plan ? { intro: day.description ?? "", items: day.plan.map((item) => ({ ...item })), parsed: false } : parsePlanText(day.description ?? "", makeId);
  const linked = new Set(parsed.items.flatMap(({ serviceId }) => serviceId ? [serviceId] : []));
  // Activities already on the day join the plan (after the written lines) so staff can place them.
  const activityLines = services.filter((service) => isPlanService(service) && !linked.has(service.id))
    .map((service) => ({ id: makeId(), time: "", title: "", description: "", serviceId: service.id }));
  const plan = [...parsed.items.filter(({ serviceId }) => !serviceId || services.some(({ id }) => id === serviceId)), ...activityLines];
  return { title: day.title ?? "", location: day.location ?? "", intro: parsed.intro, plan, photos: dayPhotos(day), services, migrated: parsed.parsed };
}

/** The day's own gallery: main photo first, then the rest (up to ten). */
export function dayPhotos(day: Pick<PlannerDay, "image" | "media" | "gallery">): DayMedia[] {
  const seen = new Set<string>();
  const main = publicMediaUrl(day.image);
  return [...(main ? [{ kind: "photo" as const, src: main }] : []), ...migratedDayMedia(day)]
    .filter(({ src }) => !seen.has(src) && Boolean(seen.add(src))).slice(0, maxDayPhotos);
}

/** Writes an editor draft back onto the day model the templates already read. */
export function dayFromDraft(day: PlannerDay, draft: DayDraft): PlannerDay {
  const [first, ...rest] = draft.photos.slice(0, maxDayPhotos);
  const main = first?.kind === "photo" ? first : undefined;
  const plan = draft.plan
    .map((item) => item.serviceId ? { id: item.id, time: "", title: "", description: "", serviceId: item.serviceId }
      : { ...item, time: item.time.trim(), title: item.title.trim(), description: item.description.trim() })
    .filter((item) => item.serviceId ? draft.services.some(({ id }) => id === item.serviceId) : item.title || item.description);
  return {
    ...day,
    title: draft.title.trim(),
    location: draft.location.trim(),
    description: draft.intro.trim(),
    plan,
    image: main?.src ?? "",
    media: main ? rest : draft.photos.slice(0, maxDayPhotos),
    gallery: undefined,
    services: draft.services,
  };
}

/** A written plan line as the customer entry list reads it (no price, never optional). */
function planEntry(item: DayPlanItem): Service {
  return { id: item.id, type: "Highlight", title: item.title, description: item.description, time: item.time,
    price: 0, cost: 0, image: "", layout: "text", internalNote: "", optional: false };
}

/**
 * The customer day plan: plan lines in order (activity lines read their service), then any plan service the
 * lines do not mention, so nothing priced ever disappears from the customer page.
 */
export function planEntries(plan: DayPlanItem[] | undefined, services: Service[]): Service[] {
  if (!plan?.length) return services;
  const used = new Set<string>();
  const entries = plan.flatMap((item) => {
    if (item.serviceId) {
      const service = services.find(({ id }) => id === item.serviceId);
      if (!service || used.has(service.id)) return [];
      used.add(service.id);
      return [service];
    }
    return item.title.trim() || item.description.trim() ? [planEntry(item)] : [];
  });
  return [...entries, ...services.filter(({ id }) => !used.has(id))];
}

/** Customer-safe plan lines for a published document. */
export function publicPlan(plan: unknown, clean: (text: string) => string = (text) => text, placeImages = false): DayPlanItem[] | undefined {
  if (!Array.isArray(plan)) return undefined;
  const items = plan.slice(0, 40).flatMap((raw): DayPlanItem[] => {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string") return [];
    const text = (value: unknown, max: number) => typeof value === "string" ? clean(value).slice(0, max) : "";
    const image = placeImages && !raw.serviceId ? publicMediaUrl(raw.image) : undefined;
    return [{ id: raw.id.slice(0, 80), time: /^\d{2}:\d{2}$/.test(raw.time) ? raw.time : "", title: text(raw.title, 160),
      description: text(raw.description, 600), ...(typeof raw.serviceId === "string" && { serviceId: raw.serviceId }), ...(image && { image }) }];
  });
  return items.length ? items : undefined;
}

/** Groups night numbers into "Night 3" / "Nights 1–6" ranges. */
export function nightRanges(nights: number[]) {
  const ranges: { from: number; to: number }[] = [];
  for (const night of [...nights].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && night === last.to + 1) last.to = night;
    else ranges.push({ from: night, to: night });
  }
  return ranges.map(({ from, to }) => ({ from, to, label: from === to ? `Night ${from} has no stay` : `Nights ${from}–${to} have no stay` }));
}
