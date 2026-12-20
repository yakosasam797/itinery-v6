import type { OperationalProposal, Traveller } from "../l-types";

/**
 * V4 · E: agencies record family names only, not each traveller's name. Travellers are told apart by
 * category and age within their family: "Adult 1", "Adult 2", "Child · 9", "Infant · 1". Ages stay: they drive pricing.
 */
export function travellerLabel(person: Pick<Traveller, "category" | "age">, adultNumber?: number): string {
  if (person.category === "Adult") return adultNumber ? `Adult ${adultNumber}` : "Adult";
  const age = Number.isInteger(person.age) && person.age >= 0 ? person.age : undefined;
  return age === undefined ? person.category : `${person.category} · ${age}`;
}

/** Labels for every traveller, adults numbered within their family. Two children of the same age get "(2)". */
export function travellerLabels(travellers: readonly Traveller[], familyOf: (person: Traveller) => string = (person) => person.familyId ?? ""):
  Map<string, string> {
  const labels = new Map<string, string>();
  const seen = new Map<string, number>();
  const adults = new Map<string, number>();
  for (const person of travellers) {
    const family = familyOf(person);
    let adult: number | undefined;
    if (person.category === "Adult") {
      adult = (adults.get(family) ?? 0) + 1;
      adults.set(family, adult);
    }
    const label = travellerLabel(person, adult);
    const key = family + "/" + label;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    labels.set(person.id, count > 1 ? `${label} (${count})` : label);
  }
  return labels;
}

/** The proposal with no traveller names, for customer pages on E. Family names stay. */
export function withoutTravellerNames(p: OperationalProposal): OperationalProposal {
  if (!p.l?.travellers.some(({ name }) => name)) return p;
  return { ...p, l: { ...p.l, travellers: p.l.travellers.map((person) => ({ ...person, name: "" })) } };
}
