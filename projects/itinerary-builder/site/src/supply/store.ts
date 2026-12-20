import { nextYear } from "./dates";
import { seedSupply } from "./fixtures";
import type {
  DateRange,
  RateCard,
  RateCardSnapshot,
  RateHistoryEntry,
  SupplyData,
  SupplyKind,
  Supplier,
  Vendor,
  VendorSupplier,
} from "./types";
import {
  isCardSnapshot,
  isLink,
  isSupplier,
  isSupplyData,
  isVendor,
  validRelations,
} from "./validation";

export { rateCardStatus } from "./card-status";
export const supplyStorageKey = "parya.supply.v1";
export interface SaveRateOptions {
  who?: string;
  when?: string;
  summary?: string;
  expectedRevision?: number;
}
export interface RateCardFilter {
  vendorId?: string;
  supplierId?: string;
  kind?: SupplyKind;
}

type Identified = { id: string };
type CardInput = RateCardSnapshot & { revision?: number };

let data: SupplyData | undefined;
let snapshot: SupplyData | undefined;
let lastRead: string | null | undefined;
const listeners = new Set<() => void>();

function readRaw(): string | null | undefined {
  try {
    return typeof window === "undefined"
      ? undefined
      : window.localStorage.getItem(supplyStorageKey);
  } catch {
    return undefined;
  }
}

function putRaw(next: SupplyData) {
  try {
    if (typeof window === "undefined") return;
    const raw = JSON.stringify(next);
    window.localStorage.setItem(supplyStorageKey, raw);
    lastRead = raw;
  } catch {
    // Keep the current in-memory workspace when storage is unavailable or full.
  }
}

function setData(next: SupplyData) {
  data = next;
  snapshot = undefined;
}

function read(): SupplyData {
  const raw = readRaw();
  if (data && (raw === undefined || raw === lastRead)) return data;
  lastRead = raw;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isSupplyData(parsed)) {
        setData(parsed);
        return parsed;
      }
    } catch {
      // Older or damaged storage is replaced with the sample workspace.
    }
  }
  const seeded = seedSupply();
  setData(seeded);
  putRaw(seeded);
  return seeded;
}

function commit(next: SupplyData) {
  if (!validRelations(next))
    throw new Error(
      "Save a matching vendor, supplier and vendor–supplier link before saving the rate card.",
    );
  setData(next);
  putRaw(next);
  for (const listener of listeners) listener();
}

function storageChanged(event: StorageEvent) {
  if (event.key !== supplyStorageKey && event.key !== null) return;
  const before = data;
  read();
  if (before !== data) for (const listener of listeners) listener();
}

export function subscribeSupply(listener: () => void): () => void {
  const startListening = listeners.size === 0;
  listeners.add(listener);
  if (startListening && typeof window !== "undefined")
    window.addEventListener("storage", storageChanged);
  read();
  return () => {
    listeners.delete(listener);
    if (!listeners.size && typeof window !== "undefined")
      window.removeEventListener("storage", storageChanged);
  };
}

export function getSupplySnapshot(): SupplyData {
  // A stable detached snapshot is required by useSyncExternalStore.
  const current = read();
  return (snapshot ??= structuredClone(current));
}

function upsert<T extends Identified>(records: T[], item: T): T[] {
  return records.some((record) => record.id === item.id)
    ? records.map((record) => (record.id === item.id ? item : record))
    : [...records, item];
}
function get<T extends Identified>(records: T[], id: string): T | undefined {
  const record = records.find((row) => row.id === id);
  return record && structuredClone(record);
}

export function listVendors(): Vendor[] {
  return structuredClone(read().vendors);
}
export function getVendor(id: string): Vendor | undefined {
  return get(read().vendors, id);
}
export function saveVendor(vendor: Vendor): Vendor {
  if (!isVendor(vendor)) throw new Error("Enter valid vendor details.");
  const current = read();
  commit({
    ...current,
    vendors: upsert(current.vendors, structuredClone(vendor)),
  });
  return structuredClone(vendor);
}

export function listSuppliers(kind?: SupplyKind): Supplier[] {
  return structuredClone(
    read().suppliers.filter((row) => !kind || row.kind === kind),
  );
}
export function getSupplier(id: string): Supplier | undefined {
  return get(read().suppliers, id);
}
export function saveSupplier(supplier: Supplier): Supplier {
  if (!isSupplier(supplier)) throw new Error("Enter valid supplier details.");
  const current = read();
  commit({
    ...current,
    suppliers: upsert(current.suppliers, structuredClone(supplier)),
  });
  return structuredClone(supplier);
}

export function listLinks(
  filter: Pick<RateCardFilter, "vendorId" | "supplierId"> = {},
): VendorSupplier[] {
  return structuredClone(
    read().links.filter(
      (row) =>
        (!filter.vendorId || row.vendorId === filter.vendorId) &&
        (!filter.supplierId || row.supplierId === filter.supplierId),
    ),
  );
}
export function getLink(id: string): VendorSupplier | undefined {
  return get(read().links, id);
}
export function saveLink(link: VendorSupplier): VendorSupplier {
  if (!isLink(link))
    throw new Error("Choose a valid vendor and supplier link.");
  const current = read();
  commit({ ...current, links: upsert(current.links, structuredClone(link)) });
  return structuredClone(link);
}

export function listRateCards(filter: RateCardFilter = {}): RateCard[] {
  return structuredClone(
    read().rateCards.filter(
      (row) =>
        (!filter.kind || row.kind === filter.kind) &&
        (!filter.vendorId || row.vendorId === filter.vendorId) &&
        (!filter.supplierId || row.supplierId === filter.supplierId),
    ),
  );
}
export function getRateCard(id: string): RateCard | undefined {
  return get(read().rateCards, id);
}

export function getRateCardRevision(
  id: string,
  revision: number,
): RateCard | undefined {
  const card = getRateCard(id);
  if (
    !card ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    revision > card.revision
  )
    return undefined;
  if (revision === card.revision) return card;
  const prior = card.history[revision]?.previousSnapshot;
  return prior
    ? { ...prior, revision, history: card.history.slice(0, revision) }
    : undefined;
}

function cardSnapshot(
  input: CardInput & { history?: RateCard["history"] },
): RateCardSnapshot {
  const { revision: _revision, history: _history, ...fields } = input;
  return structuredClone(fields);
}

function equivalent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  )
    return false;
  if (Array.isArray(a) && Array.isArray(b))
    return (
      a.length === b.length &&
      a.every((value, index) => equivalent(value, b[index]))
    );
  if (Array.isArray(a) || Array.isArray(b)) return false;
  const aFields = Object.entries(a).filter(([, value]) => value !== undefined);
  const bFields = Object.entries(b).filter(([, value]) => value !== undefined);
  return (
    aFields.length === bFields.length &&
    aFields.every(([key, value]) =>
      equivalent(value, (b as Record<string, unknown>)[key]),
    )
  );
}

function changedFields(
  before: RateCardSnapshot | null,
  after: RateCardSnapshot,
): string[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after)]);
  return [...keys].filter(
    (key) =>
      !equivalent(
        before?.[key as keyof RateCardSnapshot],
        after[key as keyof RateCardSnapshot],
      ),
  );
}

export function saveRateCard(
  input: CardInput | RateCard,
  options: SaveRateOptions = {},
): RateCard {
  const current = read();
  const saved = current.rateCards.find((card) => card.id === input.id);
  const expected = options.expectedRevision ?? input.revision;
  if (
    (saved && expected !== undefined && expected !== saved.revision) ||
    (!saved && expected !== undefined && expected !== 0)
  ) {
    throw new Error(
      "The rate card has changed. Reload its latest revision before saving.",
    );
  }
  const next = cardSnapshot(input);
  if (!isCardSnapshot(next))
    throw new Error("Check the rate card fields, dates and pricing amounts.");
  const previousSnapshot = saved ? cardSnapshot(saved) : null;
  const revision = (saved?.revision ?? 0) + 1;
  const changes = changedFields(previousSnapshot, next);
  const when = options.when ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(when)))
    throw new Error("Enter a valid rate-card save timestamp.");
  const entry: RateHistoryEntry = {
    revision,
    who: options.who?.trim() || "Demo Owner",
    when,
    changedFields: changes,
    previousSnapshot,
    summary:
      options.summary?.trim() ||
      (!saved
        ? "Created rate card"
        : changes.length
          ? "Updated " + changes.join(", ")
          : "Saved without field changes"),
  };
  const card: RateCard = {
    ...next,
    revision,
    history: [...(saved?.history ?? []), entry],
  };
  commit({ ...current, rateCards: upsert(current.rateCards, card) });
  return structuredClone(card);
}

function shiftRange<T extends DateRange>(range: T): T {
  return { ...range, from: nextYear(range.from), to: nextYear(range.to) };
}

function shiftPricing(pricing: RateCardSnapshot["pricing"]) {
  const availability = pricing.availability?.map(shiftRange);
  switch (pricing.kind) {
    case "stay":
      return {
        ...pricing,
        availability,
        seasons: pricing.seasons.map((season) => ({
          ...season,
          ranges: season.ranges.map(shiftRange),
        })),
        minimumNights: pricing.minimumNights.map(shiftRange),
        supplements: pricing.supplements.map((row) => ({
          ...row,
          ranges: row.ranges?.map(shiftRange),
        })),
      };
    case "visa":
      return {
        ...pricing,
        availability,
        products: pricing.products.map((product) => ({
          ...product,
          periods: product.periods.map((period) => ({
            ...period,
            ranges: period.ranges.map(shiftRange),
          })),
        })),
      };
    default:
      return { ...pricing, availability };
  }
}

function nextYearLabel(label: string, from: string, to: string): string {
  if (/\d{4}/.test(label)) {
    return label.replace(
      /(\d{4})([–-])(\d{2}|\d{4})\b|\d{4}/g,
      (
        match,
        start: string | undefined,
        separator: string | undefined,
        end: string | undefined,
      ) =>
        start && end
          ? String(Number(start) + 1) +
            separator +
            String(Number(end) + 1)
              .padStart(end.length, "0")
              .slice(-end.length)
          : String(Number(match) + 1),
    );
  }
  return from.slice(0, 4) === to.slice(0, 4)
    ? from.slice(0, 4)
    : from.slice(0, 4) + "–" + to.slice(2, 4);
}

export function duplicateForNextYear(
  cardId: string,
  options: Omit<SaveRateOptions, "expectedRevision"> = {},
): RateCard {
  const source = getRateCard(cardId);
  if (!source) throw new Error("The source rate card was not found.");
  const validFrom = nextYear(source.validFrom);
  const validTo = nextYear(source.validTo);
  const yearLabel = nextYearLabel(source.yearLabel, validFrom, validTo);
  const suffix = "-" + validFrom.slice(0, 4);
  const existing = getRateCard(cardId + suffix);
  if (existing) {
    if (existing.clonedFrom?.cardId === cardId) return existing;
    throw new Error("A rate card already uses the next-year copy ID.");
  }
  const copy = {
    ...cardSnapshot(source),
    id: source.id + suffix,
    code: source.code + suffix,
    name: source.name.includes(source.yearLabel)
      ? source.name.replace(source.yearLabel, yearLabel)
      : source.name + " · " + yearLabel,
    validFrom,
    validTo,
    yearLabel,
    pricing: shiftPricing(source.pricing),
    draft: true,
    source: { ...source.source, confirmed: false },
    clonedFrom: { cardId, revision: source.revision },
  } as RateCardSnapshot;
  return saveRateCard(copy, {
    ...options,
    summary: options.summary ?? "Copied " + source.code + " for " + yearLabel,
    expectedRevision: 0,
  });
}

export function resetSupply(): SupplyData {
  const seeded = seedSupply();
  commit(seeded);
  return structuredClone(seeded);
}
