import { fullTermsLimit, proposalTermsLimit, qTermsFields, termsLengthMessage, type TermsField } from "./n-terms-model";

type TermTemplate = { name: string; content: string };
type SavedTermTemplate = TermTemplate & { field: TermsField };

const templateStorageKey = "paryatech.proposal-q.terms-templates.v1";
export const templateNameLimit = 60;

const starters: Record<TermsField, TermTemplate> = {
  inclusions: {
    name: "Trip services",
    content: "Accommodation and services marked as included in your itinerary are covered by the package price.",
  },
  exclusions: {
    name: "Personal and optional expenses",
    content: "Personal expenses and optional services booked separately are excluded.",
  },
  terms: {
    name: "Traveller detail changes",
    content: "Please tell your travel planner if any traveller details change after you confirm the trip.",
  },
  paymentTerms: {
    name: "Payment reference",
    content: "Please quote your booking reference when making a payment and keep your payment receipt.",
  },
};

function isSavedTemplate(value: unknown): value is SavedTermTemplate {
  if (typeof value !== "object" || value === null) return false;
  const { field, name, content } = value as Partial<SavedTermTemplate>;
  return field !== undefined && qTermsFields.includes(field)
    && typeof name === "string" && name.trim().length > 0 && name.length <= templateNameLimit
    && typeof content === "string" && content.trim().length > 0 && content.length <= fullTermsLimit;
}

function readTemplates(): SavedTermTemplate[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(templateStorageKey) ?? "[]");
    return Array.isArray(data) ? data.filter(isSavedTemplate) : [];
  } catch {
    return [];
  }
}

const nameKey = (name: string) => name.trim().toLowerCase();

export function termTemplates(field: TermsField) {
  return [
    { ...starters[field], id: "starter", description: "Starter template" },
    ...readTemplates().filter((template) => template.field === field && template.content.length <= proposalTermsLimit())
      .map((template) => ({ ...template, id: `saved:${nameKey(template.name)}`, description: "Saved in this browser" })),
  ];
}

export function saveTermTemplate(field: TermsField, name: string, content: string) {
  const template = { field, name: name.trim(), content: content.trim() };
  if (template.content.length > proposalTermsLimit()) return termsLengthMessage(proposalTermsLimit());
  if (!isSavedTemplate(template)) return "Enter a template name and some text.";
  const saved = readTemplates();
  if (nameKey(starters[field].name) === nameKey(name)
    || saved.some((existing) => existing.field === field && nameKey(existing.name) === nameKey(name))) {
    return "This section already has a template with that name.";
  }
  try {
    localStorage.setItem(templateStorageKey, JSON.stringify([...saved, template]));
  } catch {
    return "Your browser couldn't save the template. Try again or add the terms without saving a template.";
  }
}
