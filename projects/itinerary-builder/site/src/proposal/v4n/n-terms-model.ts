import type { OperationalProposal } from "../l-types";
import type { CustomTerm } from "../v4b/contracts";
import { isVariantAG } from "../variant";

export const termsFields = ["inclusions", "exclusions", "terms"] as const;
export const qTermsFields = [...termsFields, "paymentTerms"] as const;
export type TermsField = (typeof qTermsFields)[number];
export type TermsValues = Partial<Record<TermsField, string>>;
export type ImportDestination = TermsField | "headings";
export type ImportLines = Partial<Record<TermsField, string[]>>;

export const termsLimit = 2_000;
export const termsFileLimit = 24_000;
export const fullTermsLimit = 20_000;

export function proposalTermsLimit(original = "") {
  return Math.max(isVariantAG() ? fullTermsLimit : termsLimit, original.length);
}

export function termsLengthMessage(limit: number) {
  return `This section can hold up to ${limit.toLocaleString("en-IN")} characters.`;
}

export function isLongTermsText(text: string) {
  return text.length > 480 || text.split("\n").length > 6;
}

export function isBankDetailsTitle(title: string) {
  return title.trim().toLowerCase().replace(/\s+/g, " ") === "bank details";
}

export function visibleCustomTerms(terms: CustomTerm[] | undefined) {
  if (!isVariantAG() || !terms?.some(({ title }) => isBankDetailsTitle(title))) return terms;
  return terms.filter(({ title }) => !isBankDetailsTitle(title));
}

export function hasProposalBookingTerms({ terms, paymentTerms, customTerms }: Pick<OperationalProposal, "terms" | "paymentTerms" | "customTerms">) {
  return Boolean(terms.trim() || (isVariantAG() && paymentTerms?.trim()
    && visibleCustomTerms(customTerms)?.find(({ title }) => title.trim().toLowerCase() === "cancellation policy")?.content.trim()));
}

const legacyQScheduleCopy = "A 25% deposit is due once the rooms and arrangements are confirmed. The balance is due 21 days before arrival.";

/** The Rajasthan example inherited this exact schedule from the customer template. */
export function withoutLegacyQScheduleCopy(text: string) {
  return text.startsWith(legacyQScheduleCopy) ? text.slice(legacyQScheduleCopy.length).trimStart() : text;
}

const headings: Record<string, TermsField> = {
  included: "inclusions",
  inclusions: "inclusions",
  "what's included": "inclusions",
  excluded: "exclusions",
  exclusions: "exclusions",
  "what's not included": "exclusions",
  terms: "terms",
  "booking terms": "terms",
  "cancellation and terms": "terms",
  "terms and conditions": "terms",
  "payment terms": "paymentTerms",
};

function lines(text: string) {
  return text.split(/\r\n?|\n/);
}

function headingField(line: string) {
  const label = line.replace(/^#{1,6}\s+/, "").replace(/\s*:\s*$/, "").replaceAll("’", "'").toLowerCase();
  return Object.hasOwn(headings, label) ? headings[label] : undefined;
}

export function termRows(text: string) {
  return lines(text).flatMap((value, index) => value.trim() ? [{ value, index }] : []);
}

export function editTermRows(text: string, replacement: string, index?: number) {
  const additions = lines(replacement).map((value) => value.trim()).filter(Boolean);
  if (index === undefined) return [text.trimEnd(), ...additions].filter(Boolean).join("\n");
  const original = lines(text);
  original.splice(index, 1, ...additions);
  return original.join("\n").trim();
}

export function termsImport(text: string, destination: ImportDestination): { entries: ImportLines; error?: string } {
  const entries: ImportLines = {};
  let field = destination === "headings" ? undefined : destination;
  for (const line of lines(text)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (destination === "headings") {
      const heading = headingField(trimmed);
      if (heading && heading !== "paymentTerms") {
        field = heading;
        continue;
      }
    }
    if (!field) return { entries: {}, error: "Put an Inclusions, Exclusions or Booking terms heading before the first item, or choose one destination." };
    const value = trimmed.replace(/^[-*+•]\s+/, "");
    (entries[field] ??= []).push(value);
  }
  return Object.keys(entries).length ? { entries } : { entries, error: "Add at least one item to import." };
}

export function scopedTermsImport(text: string, field: TermsField) {
  const entries: string[] = [];
  for (const { value } of termRows(text)) {
    const trimmed = value.trim();
    const heading = headingField(trimmed);
    if (heading === field) continue;
    if (heading) return { error: "Import one section at a time. Remove text for other sections first." };
    const entry = trimmed.replace(/^(?:[-*+•]|\d+[.)])(?:\s+|$)/, "");
    if (entry) entries.push(entry);
  }
  return { entries };
}

export async function readTermsFile(file: File) {
  if (file.size > termsFileLimit) return { error: "Choose a file no larger than 24 KB." };
  try {
    const content = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    if (content.includes("\0")) return { error: "Use a UTF-8 text or Markdown file." };
    return { content };
  } catch {
    return { error: "Could not read this file. Save it as UTF-8 text and try again." };
  }
}

export function mergeTerms(entries: ImportLines, saved: TermsValues, fields: readonly TermsField[] = termsFields) {
  const additions: ImportLines = {};
  const patch: TermsValues = {};
  for (const field of fields) {
    const original = saved[field] ?? "";
    const seen = new Set(termRows(original).map(({ value }) => value.trim()));
    const incoming = entries[field]?.filter((value) => {
      if (seen.has(value)) return false;
      seen.add(value);
      return true;
    });
    if (!incoming?.length) continue;
    additions[field] = incoming;
    patch[field] = editTermRows(original, incoming.join("\n"));
  }
  return { additions, patch };
}
