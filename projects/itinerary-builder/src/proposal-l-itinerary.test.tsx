import { beforeEach, expect, it } from "vitest";
import {
  applyBaliPlan,
  customerDocument,
  details,
  freeze,
  initialOperationalProposal,
  newOperationalProposal,
  operations,
  quoteFor,
  readiness,
} from "../site/src/proposal/l-model";
import {
  commitLDay,
  copyLDay,
  reconcileLSelections,
} from "../site/src/proposal/l-itinerary-model";
import { inventoryOfferings } from "../site/src/proposal/l-inventory";
import {
  withoutDay,
  withoutService,
} from "../site/src/proposal/itinerary-timeline-model";
import { queries } from "../site/src/proposal/direction-model";

beforeEach(() => localStorage.clear());

it("Simple creation requires overnight stays without requiring flights and transfers that were never requested", () => {
  const p = newOperationalProposal(queries[0]);
  expect(p.editMode).toBe("Simple");
  expect(details(p).coverage).toEqual({
    flights: false,
    hotels: true,
    transfers: false,
  });
});

it("saved day activities bind L vendor cards, retain independent identities and survive customer freezing", () => {
  let p = applyBaliPlan(initialOperationalProposal());
  p.editMode = "Simple";
  const offering = inventoryOfferings().find((s) => s.type === "Experience")!;
  const day = structuredClone(p.days[1]);
  const service = { ...offering, id: "new-highlight" };
  day.services.push(service);
  p = { ...p, ...commitLDay(p, day, day.id, 1) };
  expect(details(p).selections[service.id].inventoryId).toBe(
    offering.inventoryItemId,
  );
  expect(details(p).selections[service.id].startDay).toBe(2);
  expect(quoteFor(p).unpriced).toBe(0);
  p.operations = { ...operations(p), ratesReviewed: true };
  expect(readiness(p)).toEqual([]);
  const frozen = freeze(p);
  expect(
    frozen.document.days[1].services.find((s) => s.id === service.id)?.price,
  ).toBeGreaterThan(0);
  const patch = withoutService(p, day.id, service.id);
  p = { ...p, ...patch, l: reconcileLSelections(p, patch.days!) };
  expect(details(p).selections[service.id]).toBeUndefined();
  expect(
    customerDocument(p).days[1].services.find((s) => s.id === service.id),
  ).toBeUndefined();
  expect(
    frozen.document.days[1].services.find((s) => s.id === service.id),
  ).toBeTruthy();
});

it("moving, copying and removing Simple days keeps L selections on the right dates and prunes removed records", () => {
  const p = applyBaliPlan(initialOperationalProposal());
  const original = structuredClone(p);
  const day = p.days[1];
  const s = day.services[0];
  const moved = { ...p, ...commitLDay(p, day, day.id, 2) };
  expect(moved.days[2].id).toBe(day.id);
  expect(details(moved).selections[s.id].startDay).toBe(3);
  const copied = { ...p, ...copyLDay(p, day) };
  expect(copied.days[2].id).not.toBe(day.id);
  expect(copied.days[2].services[0].id).not.toBe(s.id);
  expect(
    details(copied).selections[copied.days[2].services[0].id].startDay,
  ).toBe(3);
  expect(details(copied).selections[copied.days[2].services[0].id]).not.toBe(
    details(p).selections[s.id],
  );
  const removed = withoutDay(p, day.id);
  const selections = reconcileLSelections(p, removed.days!).selections;
  for (const service of day.services)
    expect(selections[service.id]).toBeUndefined();
  for (const selection of Object.values(selections)) {
    expect(selection.startDay).toBeGreaterThanOrEqual(1);
    expect(selection.endDay).toBeLessThanOrEqual(removed.days!.length);
  }
  expect(p).toEqual(original);
});
