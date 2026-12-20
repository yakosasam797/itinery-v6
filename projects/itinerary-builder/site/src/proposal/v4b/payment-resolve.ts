import { createFormatters } from "@paryatech/format";
import { addDays, isCivilDate } from "../../supply/dates";
import { splitAmount, sum } from "../customer/price-breakdown";
import type { CustomerPaymentPlan, CustomerPaymentStep, DueRule, PaymentDates, ResolvePaymentDates } from "./contracts";

const format = createFormatters();
const indiaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const paymentDay = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });
const onAcceptance: DueRule = { kind: "on-acceptance" };

function civilDate(value: string): string {
  if (isCivilDate(value)) return value;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const fields = Object.fromEntries(indiaDate.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export const paymentDateText = (date: string) => paymentDay.format(new Date(date)) + " " + format.date(date);
const windowText = (days: number) => `Within ${days} ${days === 1 ? "day" : "days"} of accepting`;

export function dueDate(rule: DueRule, travelStart: string, reference: string): string {
  switch (rule.kind) {
    case "on-acceptance": return reference;
    case "after-acceptance": return addDays(reference, rule.days);
    case "before-travel": return addDays(travelStart, -rule.days);
    case "date": return isCivilDate(rule.date) ? rule.date : "";
  }
}

export function isAbsolute(rule: DueRule) {
  return rule.kind === "date" || rule.kind === "before-travel";
}

function dueDescription(rule: DueRule, date: string, accepted: boolean): Pick<CustomerPaymentStep, "dueText" | "dueDate"> {
  if (isCivilDate(date) && (accepted || isAbsolute(rule))) return { dueText: paymentDateText(date), dueDate: date };
  if (rule.kind === "after-acceptance") return { dueText: windowText(rule.days) };
  if (rule.kind === "on-acceptance") return { dueText: "When you accept" };
  return { dueText: "" };
}

export function references({ today, acceptedAt }: PaymentDates) {
  const accepted = acceptedAt ? civilDate(acceptedAt) : "";
  const reference = accepted || civilDate(today ?? new Date().toISOString());
  return { accepted, reference };
}

export function resolvePaymentPlan(plan: CustomerPaymentPlan, dates: ResolvePaymentDates): CustomerPaymentPlan {
  const { accepted, reference } = references({ ...dates, acceptedAt: dates.acceptedAt ?? plan.acceptedAt });
  return {
    ...plan,
    ...(accepted && { acceptedAt: dates.acceptedAt ?? plan.acceptedAt }),
    payers: plan.payers.map((payer) => {
      const scheduled = payer.scheduledSteps ?? payer.steps;
      if (scheduled.some(({ due }) => !due)) return payer;
      const ordered = scheduled.map((step) => {
        const date = dueDate(step.due!, dates.travelStart, reference);
        const late = !!date && isAbsolute(step.due!) && date < reference;
        return { step, date: late ? reference : date, late };
      }).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
      const allocations = splitAmount(payer.tcs, ordered.map(({ step }) => step.amount));
      const resolved = ordered.map(({ step, date, late }, index) => {
        const tcs = allocations?.[index] ?? step.tcs;
        return { ...step, ...dueDescription(late ? onAcceptance : step.due!, date, !!accepted), tcs, pays: step.amount + tcs };
      });
      const originalConfirmation = ordered.findIndex(({ step }) => step.due?.kind === "on-acceptance");
      const overdue = ordered.flatMap(({ late }, index) => late && resolved[index].pays > 0 ? [index] : []);
      if (!overdue.length) return { ...payer, steps: resolved.filter(({ pays }) => pays > 0) };
      const confirmation = originalConfirmation >= 0 ? originalConfirmation : overdue[0];
      const merging = new Set([confirmation, ...overdue]);
      const includedLabels = overdue.filter((index) => index !== confirmation).map((index) => "the " + resolved[index].label.toLowerCase());
      const first = resolved[confirmation];
      const amount = sum([...merging].map((index) => resolved[index].amount));
      const tcs = sum([...merging].map((index) => resolved[index].tcs));
      const label = first.label + (includedLabels.length ? ` (includes ${new Intl.ListFormat("en").format(includedLabels)})` : "");
      const combined = {
        ...first, label, due: onAcceptance, amount, tcs, pays: amount + tcs,
        percentLabel: merging.size === 1 ? first.percentLabel : undefined,
      };
      return {
        ...payer,
        steps: resolved.flatMap((step, index) => index === Math.min(...merging) ? [combined]
          : merging.has(index) || step.pays === 0 ? [] : [step]),
      };
    }),
  };
}
