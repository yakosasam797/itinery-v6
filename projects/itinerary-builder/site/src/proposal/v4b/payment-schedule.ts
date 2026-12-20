import { createFormatters } from "@paryatech/format";
import { daysBetween, isCivilDate } from "../../supply/dates";
import type { PriceBreakdown } from "../customer/price-breakdown";
import { priceBreakdownFor } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { billingOf } from "./families-model";
import { recommendedTierOf, tiersOf } from "./tiers-model";
import { dueDate, isAbsolute, references, resolvePaymentPlan } from "./payment-resolve";
import type {
  BillingMode, DueRule, PaymentDates, PaymentIssue, PaymentPayer, PaymentPlan, PaymentSchedule,
} from "./contracts";

export { resolvePaymentPlan } from "./payment-resolve";

export const defaultSchedule: PaymentSchedule = {
  steps: [
    { id: "s1", label: "To confirm", amount: { kind: "percent", value: 25 }, due: { kind: "on-acceptance" } },
    { id: "s2", label: "Second payment", amount: { kind: "percent", value: 50 }, due: { kind: "before-travel", days: 30 } },
  ],
  balance: { label: "Balance", due: { kind: "before-travel", days: 7 } },
  source: "agency-default",
};

const format = createFormatters();

function validRule(rule: DueRule) {
  if (rule.kind === "date") return isCivilDate(rule.date);
  if (rule.kind === "on-acceptance") return true;
  return Number.isInteger(rule.days) && rule.days >= 1 && rule.days <= (rule.kind === "after-acceptance" ? 60 : 365);
}

export function calculatePaymentPlan(
  schedule: PaymentSchedule, payers: readonly PaymentPayer[], billing: BillingMode, start: string, dates: PaymentDates = {},
): PaymentPlan {
  const issues: PaymentIssue[] = [];
  const { reference } = references(dates);
  const balanceDate = dueDate(schedule.balance.due, start, reference);
  let percentTotal = 0;
  let fixedTotal = 0;
  const steps = schedule.steps.map((step) => {
    const { kind, value } = step.amount;
    const percent = kind === "percent";
    const validValue = percent
      ? Number.isFinite(value) && value >= 1 && value <= 100 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7
      : Number.isSafeInteger(value) && value > 0;
    if (!validValue) issues.push({ severity: "error", stepId: step.id, field: "amount", message: percent ? "Enter a percentage from 1 to 100 with up to two decimals." : "Enter a positive whole rupee amount." });
    if (!step.label.trim() || step.label.trim().length > 32)
      issues.push({ severity: "error", stepId: step.id, field: "label", message: "Enter a payment label of 1 to 32 characters." });
    if (validValue) {
      if (percent) percentTotal += Math.round(value * 100);
      else fixedTotal += value;
    }
    return { ...step, validValue };
  });
  if (percentTotal > 10000) issues.push({ severity: "error", code: "percent-overflow", message: `Steps add up to ${percentTotal / 100}%. Lower one so the balance isn't negative.` });
  if (!schedule.balance.label.trim() || schedule.balance.label.trim().length > 32)
    issues.push({ severity: "error", stepId: "balance", field: "label", message: "Enter a balance label of 1 to 32 characters." });
  // A trip whose start date has already passed (an old proposal or a demo on last season's rates): no due date can
  // fall before travel, so say that once for the schedule instead of marking every Due field as an error.
  const started = isCivilDate(start) && start < reference;
  if (started) issues.push({ severity: "warning", code: "trip-started",
    message: `The trip dates (from ${format.date(start)}) have passed, so every payment is due on acceptance. Change the dates in Trip to plan the payments.` });
  for (const step of [...steps, { ...schedule.balance, id: "balance" }]) {
    const { due, id } = step;
    if (!validRule(due)) {
      issues.push({ severity: "error", stepId: id, field: "due", message: "Enter a valid due date or number of days." });
      continue;
    }
    if (started) continue;
    const date = dueDate(due, start, reference);
    if (date && isCivilDate(start) && date > start)
      issues.push({ severity: "error", stepId: id, field: "due", message: "Due after the trip starts." });
    if (id !== "balance" && date && balanceDate && date > balanceDate && date > reference)
      issues.push({ severity: "error", stepId: id, field: "due", message: "This is due after the balance. Move it earlier or change the balance date." });
    if (date && isAbsolute(due) && date < reference)
      issues.push({ severity: "warning", stepId: id, message: due.kind === "before-travel"
        ? `Travel is ${daysBetween(reference, start)} days away, so the ${due.days}-day payment is due on acceptance.`
        : `${step.label} is due on acceptance because its due date has passed.` });
  }

  const scheduled = payers.map((payer) => {
    let remaining = payer.total;
    if (percentTotal <= 10000 && fixedTotal > 0 && fixedTotal * 10000 > payer.total * (10000 - percentTotal))
      issues.push({ severity: "error", code: "fixed-overflow", familyId: payer.familyId, message: `Payment amounts exceed the total for ${payer.name}.` });
    const instalments = steps.map(({ id, label, amount: rule, due, validValue }) => {
      const percent = rule.kind === "percent";
      const requested = !validValue ? 0 : percent
        ? Math.round(payer.total * Math.round(rule.value * 100) / 10000) : rule.value;
      const amount = Math.min(requested, remaining);
      if (!percent && amount < requested) issues.push({
        severity: "warning", code: "fixed-reduced", stepId: id, familyId: payer.familyId,
        message: `${label} was reduced to ${format.money(amount, { minimumFractionDigits: 0 })} for ${payer.name}.`,
      });
      remaining -= amount;
      return { label, due, dueText: "", amount, pays: amount, tcs: 0, percentLabel: percent ? `${rule.value}%` : undefined };
    });
    if (remaining === 0 && payer.total > 0)
      issues.push({ severity: "warning", code: "zero-balance", stepId: "balance", familyId: payer.familyId, message: `Balance is ₹0 for ${payer.name}. Remove a step or lower an amount.` });
    const scheduledSteps = [...instalments, {
      ...schedule.balance, dueText: "", amount: remaining, tcs: 0, pays: remaining,
      percentLabel: payer.total ? `${Math.round(remaining * 100 / payer.total)}%` : undefined,
    }];
    return { ...payer, steps: scheduledSteps, scheduledSteps, pays: payer.total + payer.tcs };
  });
  return { ...resolvePaymentPlan({ billing, payers: scheduled }, { ...dates, travelStart: start }), issues };
}

export function paymentPlanFromBreakdown(
  p: OperationalProposal, schedule: PaymentSchedule, breakdown: PriceBreakdown | undefined, dates?: PaymentDates,
): PaymentPlan {
  const billing = breakdown?.fixed ? "lead" : billingOf(p);
  const payers: PaymentPayer[] = breakdown?.status !== "ready" ? []
    : billing === "per-family" && breakdown.familyShares?.length
      ? breakdown.familyShares.map(({ familyId, total }) => ({
          familyId,
          name: breakdown.families?.find(({ id }) => id === familyId)?.name ?? "Your family",
          total,
          tcs: breakdown.tcsByFamily?.[familyId] ?? 0,
        }))
      : [{ familyId: "all", name: "Your trip", total: breakdown.total, tcs: breakdown.tcs?.amount ?? 0 }];
  return calculatePaymentPlan(schedule, payers, billing, p.start, dates);
}

export function paymentPlanFor(p: OperationalProposal, tierId?: string, dates?: PaymentDates): PaymentPlan {
  const tier = tiersOf(p).find(({ id }) => id === tierId) ?? recommendedTierOf(p);
  return paymentPlanFromBreakdown(p, tier.schedule, priceBreakdownFor(p, tier.id), dates);
}
