import type { CustomerPaymentPlan, CustomerStay, CustomerTerms } from "../v4b/contracts";

type SharedTerms = Pick<CustomerTerms, "inclusions" | "exclusions" | "terms">;

function dinnerStays(stays: readonly Pick<CustomerStay, "title" | "mealPlan">[]) {
  return [...new Set(stays.flatMap(({ title, mealPlan }) => {
    const board = mealPlan.trim().toLowerCase();
    const includesDinner = /^(?:half board|full board|breakfast and dinner|breakfast and dinner included|all meals|all-inclusive|all inclusive)$/.test(board);
    return includesDinner && title.trim() ? [title.trim()] : [];
  }))];
}

function qualifyDinnerExclusions(exclusions: string) {
  return exclusions.replace(/\bdinners?\b(?=\s*(?:[,.;!?]|$|(?:are |is )?(?:excluded|not included)\b)|\s+and\s+(?:gratuities|tips)\b)/gi,
    (word, offset: number) => {
      const prefix = exclusions.slice(0, offset);
      const generic = /(?:^|[,\n.;:]\s*|(?:all|lunch(?:es)? and)\s*)$/i.test(prefix);
      const beforeFinalItem = /^\s+and\s+(?:gratuities|tips)\b/i.test(exclusions.slice(offset + word.length));
      return generic ? `${word} outside the included hotel meal plans${beforeFinalItem ? "," : ""}` : word;
    });
}

const timingSentence = /^(?:[-*•]\s*)?(?:(?:a|an|the|your)\s+)?(?:\d+(?:\.\d+)?%\s+)?(?:\w+\s+)?(?:deposit|balance|payment|instalment|installment)(?:\s+\w+){0,3}\s+(?:due|payable|must be paid)\b/i;

function cancellationAndConditions(terms: string) {
  return terms.split(/\r?\n/).map((line) => line
    .split(/(?<=[.!?])\s+(?=[A-Z\d])/)
    .filter((sentence) => !timingSentence.test(sentence.trim()) || /\b(?:cancel\w*|refund\w*|non.refund\w*|penalt\w*|unless)\b/i.test(sentence))
    .join(" "))
    .filter((line) => line.trim()).join("\n");
}

/** Project explicit service facts and the selected payment schedule into the frozen customer copy. */
export function customerTermsFor(source: SharedTerms, stays: readonly Pick<CustomerStay, "title" | "mealPlan">[],
  payments?: CustomerPaymentPlan, authoredOnly = false): CustomerTerms {
  const followsPaymentSchedule = Boolean(payments?.payers.some(({ steps }) => steps.some(({ pays }) => pays > 0)));
  if (authoredOnly) return {
    inclusions: source.inclusions,
    exclusions: source.exclusions,
    terms: source.terms,
    followsPaymentSchedule,
  };
  const dinners = dinnerStays(stays);
  const dinnerNote = dinners.length
    ? `Dinner is included where shown for your stays at ${new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(dinners)}.`
    : "";
  return {
    inclusions: [source.inclusions.trim(), dinnerNote].filter(Boolean).join("\n"),
    exclusions: dinners.length ? qualifyDinnerExclusions(source.exclusions) : source.exclusions,
    terms: followsPaymentSchedule ? cancellationAndConditions(source.terms) : source.terms,
    followsPaymentSchedule,
  };
}
