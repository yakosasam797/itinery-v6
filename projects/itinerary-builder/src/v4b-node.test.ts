// @vitest-environment node
import { expect, it } from "vitest";
import type { FrozenVersion } from "../site/src/proposal/l-types";
import type { CustomerPaymentPlan } from "../site/src/proposal/v4b/contracts";
import { baliCustomerTiers } from "../site/src/proposal/v4b/fixtures";
import { resolvePaymentPlan } from "../site/src/proposal/v4b/payment-resolve";
import { withVersionResponse } from "../site/src/proposal/v4b/version-response";

it("resolves the accepted option's payment dates in Node", () => {
  const plan: CustomerPaymentPlan = {
    billing: "lead",
    payers: [{
      familyId: "all", name: "Your trip", total: 100, tcs: 2, pays: 102,
      steps: [{ label: "To confirm", due: { kind: "on-acceptance" }, dueText: "When you accept", amount: 100, tcs: 2, pays: 102 }],
    }],
  };
  const start = "2027-01-17";
  const at = "2026-12-15T21:30:00Z";
  const version: FrozenVersion = {
    id: "v1", number: 1, created: "2026-12-01", expires: "2026-12-31",
    document: {
      id: "bali", title: "Bali", client: "Rahul Sharma", leadName: "Rahul Sharma",
      destination: "Bali", start, travelers: 4, intro: "", cover: "", days: [],
      inclusions: "", exclusions: "", terms: "", status: "Ready", updated: "2026-12-01",
      tiers: baliCustomerTiers.map((tier) => ({ ...tier, payments: plan })),
    },
  };
  const resolved = resolvePaymentPlan(plan, { travelStart: start, acceptedAt: at });
  const accepted = withVersionResponse(version, { status: "Accepted", tierId: "premium", at, name: "Rahul Sharma", note: "" });
  expect(typeof window).toBe("undefined");
  expect(resolved.payers[0].steps[0].dueDate).toBe("2026-12-16");
  expect(accepted.response).toMatchObject({ tierId: "premium", acceptedBy: "Rahul Sharma" });
  expect(accepted.document.tiers?.find(({ id }) => id === "premium")?.payments).toEqual(resolved);
  expect(accepted.document.tiers?.find(({ id }) => id === "comfort")?.payments).toEqual(plan);
});
