import { describe, expect, it } from "vitest";
import {
  withoutDay,
  withoutService,
} from "../site/src/proposal/itinerary-timeline-model";
import {
  factsFor,
  freeze,
  initialOperationalProposal,
  isOperationalProposal,
  operations,
  quoteFor,
} from "../site/src/proposal/operations-model";

describe("J itinerary removal", () => {
  it("removes a service's rate, facts and markup while preserving saved customer versions", () => {
    const p = initialOperationalProposal();
    const service = p.days[0].services[0];
    p.operations = {
      ...operations(p),
      facts: { [service.id]: factsFor(p, service, 1) },
    };
    p.pricing = {
      taxPercent: 0,
      marginMode: "service",
      marginPercent: 0,
      serviceMargins: { [service.id]: 10 },
    };
    p.operations.versions = [freeze(p)];
    const frozen = JSON.stringify(p.operations.versions);
    const before = quoteFor(p).total;
    const next = { ...p, ...withoutService(p, p.days[0].id, service.id) };
    expect(next.days[0].services.some((s) => s.id === service.id)).toBe(false);
    expect(next.operations!.rates[service.id]).toBeUndefined();
    expect(next.operations!.facts[service.id]).toBeUndefined();
    expect(next.pricing!.serviceMargins[service.id]).toBeUndefined();
    expect(quoteFor(next).total).toBe(before - service.price * 1.1);
    expect(JSON.stringify(next.operations!.versions)).toBe(frozen);
    expect(p.days[0].services.some((s) => s.id === service.id)).toBe(true);
    expect(isOperationalProposal(next)).toBe(true);
  });
  it("shortens crossing room spans, shifts later service dates, and requires rate review after removing a day", () => {
    const p = initialOperationalProposal();
    const crossing = p.days[0].services[1],
      later = p.days[2].services[0];
    p.operations = {
      ...operations(p),
      facts: {
        [crossing.id]: {
          ...factsFor(p, crossing, 1),
          basis: "Per room",
          startDay: 1,
          endDay: 4,
        },
        [later.id]: { ...factsFor(p, later, 3), startDay: 3, endDay: 3 },
      },
    };
    const next = { ...p, ...withoutDay(p, p.days[1].id) };
    expect(next.days.length).toBe(p.days.length - 1);
    expect(next.operations!.facts[crossing.id].endDay).toBe(3);
    expect(next.operations!.facts[later.id].startDay).toBe(2);
    expect(next.operations!.facts[later.id].endDay).toBe(2);
    expect(next.operations!.ratesReviewed).toBe(false);
    for (const removed of p.days[1].services)
      expect(next.operations!.rates[removed.id]).toBeUndefined();
    expect(isOperationalProposal(next)).toBe(true);
  });
  it("allows removing the final day and keeps one fresh empty day valid for further planning", () => {
    const p = initialOperationalProposal();
    p.days = p.days.slice(0, 1);
    p.days[0].image = "/a-banner.jpg";
    const originalId = p.days[0].id;
    const next = { ...p, ...withoutDay(p, originalId) };
    expect(next.days).toHaveLength(1);
    expect(next.days[0].id).not.toBe(originalId);
    expect(next.days[0].services).toEqual([]);
    expect(next.days[0].image).toBe("");
    expect(next.operations!.rates).toEqual({});
    expect(isOperationalProposal(next)).toBe(true);
  });
});
