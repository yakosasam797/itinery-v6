import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { customerDocument, loadOperations, operations, proposalWorkspaceStorageKey, readiness, shareableCommercialOptionIds } from "../l-model";
import { isOperationalProposal } from "../operations-model";
import { addTier } from "../v4b/tiers-model";
import { commercialSummary, copyCommercialOption, reconcileCommercialOptions, setCommercialManual, setCommercialPrice } from "../v4o/commercial";
import { detailedSellingContext } from "../v4p/detailed";
import { sRajasthanId, sRajasthanProposal, tRajasthanId } from "./demo";
import { calculateTransportCost, type TransportQuote } from "./transport-cost";

beforeEach(() => {
  vi.stubGlobal("location", { search: "?version=ad" });
  vi.stubGlobal("localStorage", { getItem: () => null });
});
afterEach(() => vi.unstubAllGlobals());

it("fills both Rajasthan options and the private lead contact deterministically", () => {
  const proposal = sRajasthanProposal();
  expect(proposal).toEqual(sRajasthanProposal());
  expect(isOperationalProposal(JSON.parse(JSON.stringify(proposal)))).toBe(true);
  expect(proposal).toMatchObject({
    id: sRajasthanId, client: "Maya Mehta", rooms: 4,
    l: { billing: "per-family", customerContact: { email: "maya.mehta@example.com", phone: "+1 202 555 0184" } },
  });
  expect(readiness(proposal)).toEqual([]);
  expect(Object.values(proposal.lBookings!).every(({ booked }) => !booked)).toBe(true);
  for (const optionId of ["comfort", "premium"]) {
    const summary = commercialSummary(proposal, optionId);
    expect(summary).toMatchObject({ optionId, state: "priced", missing: 0, tcsRate: 0, taxPercent: 5 });
    expect(summary.services.every(({ supplierCost, manual }) => supplierCost !== null && manual?.origin === "agency-data")).toBe(true);
    const transport = summary.services.filter(({ service }) => service.type === "Transfer");
    expect(transport.map(({ supplierCost }) => supplierCost)).toEqual(
      optionId === "premium" ? [4_000, 9_084, 13_550, 46_650, 0, 5_000] : [4_000, 9_084, 13_550, 42_900, 0, 4_500],
    );
    expect(transport.map(({ manual }) => manual?.transport?.purpose)).toEqual([
      "airport-pickup", "local", "intercity", "outstation", "intercity", "airport-drop",
    ]);
    expect(transport.find(({ manual }) => manual?.transport?.purpose === "outstation")?.manual?.transport?.vehicle)
      .toMatchObject({ model: optionId === "premium" ? "Force Traveller" : "Toyota Innova Crysta" });
    const hotel = summary.services.find(({ service }) => service.id === (optionId === "premium" ? "jaipur-stay-premium" : "jaipur-stay"));
    expect(hotel?.manual?.stayCharges?.map(({ label }) => label)).toEqual(expect.arrayContaining([
      expect.stringMatching(/^Room 04 · /), "Room 01 · Child age 4 · without bed", "Room 04 · Child age 7 · extra bed",
    ]));
    expect(detailedSellingContext(proposal, optionId).issues).toEqual([]);
  }
  const preview = customerDocument(proposal, proposal.customerLayout, { today: "2026-12-02" });
  expect(preview.tiers).toHaveLength(2);
  expect(preview.tiers![1].quote.total).toBeGreaterThan(preview.tiers![0].quote.total);
  for (const { payments, quote } of preview.tiers!) {
    expect(payments.payers.map(({ familyId }) => familyId)).toEqual(["maya", "arjun"]);
    expect(payments.payers.reduce((sum, { pays }) => sum + pays, 0)).toBe(quote.total);
  }
  expect(JSON.stringify(preview)).not.toMatch(/maya\.mehta@example\.com|0184|agency-data|supplier cost/i);
});

it("keeps distinct editable records alongside the frozen customer history", () => {
  const versions = operations(sRajasthanProposal()).versions;
  expect(versions.map(({ number, response, share, parentVersionId, document, commercial }) => ({
    number, status: response?.status, share, parentVersionId, tiers: document.tiers?.length,
    billing: commercial?.proposal.l?.billing, snapshotId: commercial?.proposal.id,
  }))).toEqual([
    { number: 1, status: "Declined", share: undefined, parentVersionId: undefined, tiers: 1, billing: "lead", snapshotId: sRajasthanId },
    { number: 2, status: "Changes requested", share: undefined, parentVersionId: versions[0].id, tiers: 2, billing: "lead", snapshotId: sRajasthanId },
    { number: 3, status: "Accepted", share: undefined, parentVersionId: versions[1].id, tiers: 2, billing: "per-family", snapshotId: sRajasthanId },
  ]);
  for (const { document, commercial } of versions) {
    expect(operations(commercial!.proposal).versions).toEqual([]);
    for (const option of document.tiers!) expect(commercialSummary(commercial!.proposal, option.id).missing).toBe(0);
  }
  expect(versions[2].document.tiers?.[0].payments.payers[0].steps.at(-1)?.dueDate).toBe("2027-02-03");
});

it("preserves V4 S costing when a bundled transport leg loses its covering hire", () => {
  const proposal = sRajasthanProposal();
  const withoutHire = reconcileCommercialOptions({ ...proposal, days: proposal.days.map((day) => ({
    ...day, services: day.services.filter(({ id }) => id !== "jodhpur-drive"),
  })) });
  expect(commercialSummary(withoutHire, "comfort")).toMatchObject({ state: "priced", missing: 0 });
  const amount = detailedSellingContext(withoutHire, "comfort").allocated;
  const repriced = { ...withoutHire, ...setCommercialPrice(withoutHire, "comfort", {
    mode: "package", amount, taxPercent: 5, gstBasis: "exclusive",
  }) };
  expect(shareableCommercialOptionIds(repriced)).toContain("comfort");
});

it.each(["removed", "optional", "renamed"] as const)("requires its own cost when a covered leg's hire is %s in V4 T", (change) => {
  vi.stubGlobal("location", { search: "?version=ae" });
  const proposal = sRajasthanProposal(tRajasthanId);
  const restored: typeof proposal = JSON.parse(JSON.stringify(proposal));
  expect(isOperationalProposal(restored)).toBe(true);
  const adjusted = reconcileCommercialOptions({ ...restored, days: restored.days.map((day) => ({
    ...day, services: day.services.flatMap((service) => {
      if (service.id !== "jodhpur-drive") return [service];
      if (change === "removed") return [];
      if (change === "optional") return [{ ...service, optional: true }];
      return [{ ...service, title: "New private hire" }];
    }),
  })) });
  const statusForLeg = (p: typeof proposal) => commercialSummary(p, "comfort").services.find(({ service }) => service.id === "aravalli-drive");
  expect(statusForLeg(restored)).toMatchObject({ supplierCost: 0, manual: { coveredByServiceId: "jodhpur-drive" } });
  expect(JSON.stringify(customerDocument(restored, restored.customerLayout))).not.toMatch(/coveredByServiceId|bundleScope/);
  expect(statusForLeg(adjusted)).toMatchObject({ supplierCost: null, missingTransportCoverage: true });
  expect(commercialSummary(adjusted, "comfort").state).toBe("partial");
  expect(commercialSummary(adjusted, "premium")).toMatchObject({ state: "priced", missing: 0 });
  expect(shareableCommercialOptionIds(adjusted)).toEqual(["premium"]);

  const repriced = { ...adjusted, ...setCommercialManual(adjusted, "comfort", "aravalli-drive", {
    supplier: "", amount: 2_500, currency: "INR",
  }) };
  expect(statusForLeg(repriced)).toMatchObject({ supplierCost: 2_500 });
  expect(statusForLeg(repriced)).not.toHaveProperty("missingTransportCoverage");

  const confirmedFree = { ...adjusted, ...setCommercialManual(adjusted, "comfort", "aravalli-drive", {
    supplier: "", amount: 0, currency: "INR", transport: statusForLeg(restored)?.manual?.transport,
  }) };
  expect(statusForLeg(confirmedFree)).toMatchObject({ supplierCost: 0 });
  expect(statusForLeg(confirmedFree)).not.toHaveProperty("missingTransportCoverage");
});

it("carries valid transport costing to an option copied from Comfort in V4 T", () => {
  vi.stubGlobal("location", { search: "?version=ae" });
  const proposal = sRajasthanProposal(tRajasthanId);
  const copied = copyCommercialOption(proposal, addTier(proposal, {
    id: "copy", name: "Comfort copy", sourceTierId: "comfort",
  }), "comfort", "copy");
  expect(commercialSummary(copied, "copy")).toMatchObject({ missing: 0, price: null });
  expect(commercialSummary(copied, "copy").services.find(({ service }) => service.id === "aravalli-drive"))
    .toMatchObject({ supplierCost: 0, manual: { coveredByServiceId: "jodhpur-drive" } });
});

it("reopens covered transport pricing when the paid hire's scope changes, while allowing rate corrections", () => {
  vi.stubGlobal("location", { search: "?version=ae" });
  const proposal = sRajasthanProposal(tRajasthanId);
  const { services } = commercialSummary(proposal, "comfort");
  const hire = services.find(({ service }) => service.id === "jodhpur-drive")?.manual;
  const transport = hire?.transport;
  if (!hire || transport?.pricing.kind !== "outstation") throw new Error("Expected the Rajasthan outstation quote.");
  const withHire = (nextTransport: TransportQuote) => ({
    ...proposal, ...setCommercialManual(proposal, "comfort", "jodhpur-drive", {
      ...hire, amount: calculateTransportCost(nextTransport)!, transport: nextTransport,
    }),
  });
  const withRateCorrection = withHire({ ...transport, pricing: { ...transport.pricing, rate: 25 } });
  expect(commercialSummary(withRateCorrection, "comfort")).toMatchObject({ state: "priced", missing: 0 });
  expect(shareableCommercialOptionIds(withRateCorrection)).toEqual(["comfort", "premium"]);

  for (const newHire of [
    { ...transport, dropoff: "Hotel in Jodhpur" },
    { ...transport, pricing: { ...transport.pricing, days: 1 } },
  ]) {
    const changed = withHire(newHire);
    const comfort = commercialSummary(changed, "comfort");
    expect(comfort).toMatchObject({ state: "partial", missing: 1 });
    expect(comfort.services.find(({ service }) => service.id === "aravalli-drive"))
      .toMatchObject({ supplierCost: null, missingTransportCoverage: true });
    expect(shareableCommercialOptionIds(changed)).toEqual(["premium"]);
  }
});

it("needs a separate price when staff move the zero-cost transfer outside its original quoted route", () => {
  vi.stubGlobal("location", { search: "?version=ae" });
  const proposal = sRajasthanProposal(tRajasthanId);
  const findLeg = (p: typeof proposal) => commercialSummary(p, "comfort").services
    .find(({ service }) => service.id === "aravalli-drive");
  const manual = findLeg(proposal)?.manual;
  if (!manual?.transport) throw new Error("Expected the bundled Ranakpur transfer.");
  const transport = { ...manual.transport, dropoff: "Hotel in Ahmedabad" };
  const changed = { ...proposal, ...setCommercialManual(proposal, "comfort", "aravalli-drive", { ...manual, transport }) };
  expect(findLeg(changed)).toMatchObject({ supplierCost: null, missingTransportCoverage: true });
  expect(shareableCommercialOptionIds(changed)).toEqual(["premium"]);

  const confirmedFree = { ...changed, ...setCommercialManual(changed, "comfort", "aravalli-drive", {
    supplier: "", amount: 0, currency: "INR", transport,
  }) };
  expect(findLeg(confirmedFree)).toMatchObject({ supplierCost: 0 });
  expect(findLeg(confirmedFree)).not.toHaveProperty("missingTransportCoverage");
});

it("opens the same priced itinerary with independent records in S and T", () => {
  const editedS = { ...sRajasthanProposal(), title: "Saved from S" };
  const sKey = proposalWorkspaceStorageKey();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => key === sKey ? JSON.stringify([editedS]) : null,
  });

  vi.stubGlobal("location", { search: "?version=ae" });
  expect(proposalWorkspaceStorageKey()).not.toBe(sKey);
  const tRecords = loadOperations().records;
  expect(tRecords.some(({ id }) => id === sRajasthanId)).toBe(false);
  const tProposal = tRecords.find(({ id }) => id === tRajasthanId)!;
  expect(tProposal.title).toBe(sRajasthanProposal().title);
  const tVersions = operations(tProposal).versions;
  expect(tVersions).toHaveLength(3);
  expect(tVersions.every(({ id, commercial }) => id.startsWith(tRajasthanId) && commercial?.proposal.id === tRajasthanId)).toBe(true);

  vi.stubGlobal("location", { search: "?version=ad" });
  const sRecords = loadOperations().records;
  expect(sRecords.find(({ id }) => id === sRajasthanId)?.title).toBe(editedS.title);
  expect(sRecords.some(({ id }) => id === tRajasthanId)).toBe(false);
});
