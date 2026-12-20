import { describe, expect, it } from "vitest";
import {
  calculatePaymentPlan, defaultSchedule, resolvePaymentPlan, type PaymentPayer, type PaymentSchedule,
} from "../site/src/proposal/v4b/contracts";
import { baliComfortPayments, baliPremiumPayments } from "../site/src/proposal/v4b/fixtures";

const travelStart = "2027-01-17";
const today = "2026-11-24";
const fixtures = [baliComfortPayments, baliPremiumPayments];
const payers = (index: number): PaymentPayer[] => fixtures[index].payers.map(({ familyId, name, total, tcs }) => ({ familyId, name, total, tcs }));
const amounts = (steps: { amount: number; tcs: number; pays: number }[]) => steps.map(({ amount, tcs, pays }) => [amount, tcs, pays]);

describe("V4 B payment schedule", () => {
  it.each([0, 1])("T5/T6 calculates round-half-up instalments and TCS for worked option %s", (index) => {
    const plan = calculatePaymentPlan(defaultSchedule, payers(index), "per-family", travelStart, { today });
    expect(plan.issues).toEqual([]);
    expect(plan.payers.map(({ steps }) => amounts(steps))).toEqual(fixtures[index].payers.map(({ steps }) => amounts(steps)));
    expect(plan.payers[0].steps.map(({ dueText }) => dueText)).toEqual(["When you accept", "Fri 18 Dec 2026", "Sun 10 Jan 2027"]);
  });

  it("T7 retains rules and resolves civil dates in the agency time zone after acceptance", () => {
    const schedule = structuredClone(defaultSchedule);
    schedule.steps.splice(1, 0, { id: "five", label: "Reserve guests", amount: { kind: "percent", value: 5 }, due: { kind: "after-acceptance", days: 3 } });
    const plan = calculatePaymentPlan(schedule, payers(0), "per-family", travelStart, { today });
    expect(plan.payers[0].steps.map(({ dueText }) => dueText)).toEqual(["When you accept", "Within 3 days of accepting", "Fri 18 Dec 2026", "Sun 10 Jan 2027"]);
    expect(plan.payers[0].steps.slice(0, 2).map(({ dueDate }) => dueDate)).toEqual([undefined, undefined]);
    const accepted = resolvePaymentPlan(plan, { travelStart, acceptedAt: "2026-11-24T21:30:00-04:00" });
    expect(accepted.acceptedAt).toBe("2026-11-24T21:30:00-04:00");
    expect(accepted.payers[0].steps.map(({ dueDate }) => dueDate)).toEqual(["2026-11-25", "2026-11-28", "2026-12-18", "2027-01-10"]);
    expect(accepted.payers[0].steps[1].due).toEqual({ kind: "after-acceptance", days: 3 });
    expect(resolvePaymentPlan(accepted, { travelStart, today: "2027-01-15" })).toEqual(accepted);
  });

  it("T8 combines overdue payments but keeps their original rules and totals", () => {
    const plan = calculatePaymentPlan(defaultSchedule, payers(0), "per-family", travelStart, { today: "2027-01-01" });
    const payer = plan.payers[0];
    expect(payer.steps[0]).toMatchObject({
      dueText: "When you accept", label: "To confirm (includes the second payment)", pays: 163487,
    });
    expect(payer.scheduledSteps?.[1].due).toEqual({ kind: "before-travel", days: 30 });
    expect(plan.issues[0]).toMatchObject({ severity: "warning", stepId: "s2" });
    const accepted = resolvePaymentPlan(plan, { travelStart, acceptedAt: "2027-01-02" });
    expect(accepted.payers[0].steps.map(({ dueDate }) => dueDate)).toEqual(["2027-01-02", "2027-01-10"]);
  });

  it("keeps payments with the same due date in separate rows", () => {
    const schedule = structuredClone(defaultSchedule);
    schedule.steps[0].due = { kind: "date", date: "2026-12-18" };
    const plan = calculatePaymentPlan(schedule, payers(0), "per-family", travelStart, { today });
    expect(plan.payers[0].steps.map(({ dueDate }) => dueDate)).toEqual(["2026-12-18", "2026-12-18", "2027-01-10"]);
  });

  it("T9 charges each payer the full fixed deposit and clamps an amount above that payer's total", () => {
    const schedule = structuredClone(defaultSchedule);
    schedule.steps[0] = { id: "s1", label: "Deposit", amount: { kind: "fixed", value: 25000 }, due: { kind: "on-acceptance" } };
    const plan = calculatePaymentPlan(schedule, payers(0), "per-family", travelStart, { today });
    expect(plan.payers.map(({ steps }) => steps.map(({ amount }) => amount))).toEqual([[25000, 106854, 81854], [25000, 46448, 21448]]);
    expect(plan.payers[0].steps[0].percentLabel).toBeUndefined();
    schedule.steps[0].amount.value = 100000;
    const clamped = calculatePaymentPlan(schedule, payers(0), "per-family", travelStart, { today });
    expect(clamped.payers[1].steps).toMatchObject([{ label: "Deposit", amount: 92896, tcs: 1858, pays: 94754 }]);
    expect(clamped.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ familyId: "sunita", severity: "warning", stepId: "s1", message: expect.stringContaining("was reduced to ₹92,896") }),
      expect.objectContaining({ familyId: "sunita", severity: "warning", stepId: "balance" }),
      expect.objectContaining({ familyId: "sunita", severity: "error" }),
    ]));
  });

  it("T10 validates the combined percentage, the balance's order and travel cut-off", () => {
    const schedule: PaymentSchedule = {
      ...structuredClone(defaultSchedule),
      steps: [
        { id: "a", label: "Deposit", amount: { kind: "percent", value: 60 }, due: { kind: "after-acceptance", days: 60 } },
        { id: "b", label: "Second payment", amount: { kind: "percent", value: 50 }, due: { kind: "date", date: "2027-01-18" } },
      ],
      source: "edited",
    };
    const plan = calculatePaymentPlan(schedule, payers(0), "per-family", travelStart, { today });
    expect(plan.issues.filter(({ severity }) => severity === "error").map(({ message }) => message)).toEqual(expect.arrayContaining([
      "Steps add up to 110%. Lower one so the balance isn't negative.",
      "This is due after the balance. Move it earlier or change the balance date.",
      "Due after the trip starts.",
    ]));
  });
});
