import { describe, expect, it } from "vitest";
import {
  copyProposal,
  customerDocument,
  factsFor,
  freeze,
  initialOperationalProposal,
  isOperationalProposal,
  lineAmount,
  loadOperations,
  operations,
  operationsStorageKey,
  quoteFor,
  readiness,
} from "../site/src/proposal/operations-model";
import { queries } from "../site/src/proposal/direction-model";

describe("H proposal operations", () => {
  it("reconciles room-night, person and vehicle units; excludes optional and unknown rates", () => {
    const p = initialOperationalProposal();
    const service = p.days[0].services[0];
    service.price = 1000;
    const o = operations(p);
    p.operations = {
      ...o,
      facts: {
        [service.id]: {
          ...factsFor(p, service, 1),
          basis: "Per room",
          quantity: 2,
          startDay: 1,
          endDay: 4,
        },
      },
    };
    expect(lineAmount(p, service)).toBe(6000);
    p.operations.facts[service.id].basis = "Per person";
    expect(lineAmount(p, service)).toBe(2000);
    p.operations.rates[service.id] = "Unpriced";
    expect(lineAmount(p, service)).toBe(0);
    expect(quoteFor(p).complete).toBe(false);
    expect(() => freeze(p)).toThrow(/rate/);
    p.operations.rates[service.id] = "Included at no charge";
    expect(lineAmount(p, service)).toBe(0);
    expect(quoteFor(p).unpriced).toBe(0);
    service.optional = true;
    p.operations.rates[service.id] = "Unpriced";
    expect(quoteFor(p).unpriced).toBe(0);
  });
  it("copies with independent identities and clears previous parties, quote overrides and response history", () => {
    const p = initialOperationalProposal();
    p.quotedPrice = 99999;
    p.decision = {
      status: "Accepted",
      name: "Private",
      note: "Private note",
      at: new Date().toISOString(),
    };
    p.operations = { ...operations(p), versions: [freeze(p)] };
    const copy = copyProposal(p, queries[2]);
    expect(copy.id).not.toBe(p.id);
    expect(copy.days[0].id).not.toBe(p.days[0].id);
    expect(copy.days[0].services[0].id).not.toBe(p.days[0].services[0].id);
    expect(copy.client).toBe(queries[2].client);
    expect(copy.travelers).toBe(5);
    expect(copy.quotedPrice).toBeUndefined();
    expect(copy.decision).toBeUndefined();
    expect(operations(copy).versions).toEqual([]);
    expect(operations(copy).ratesReviewed).toBe(false);
    expect(operations(copy).rooms).toEqual([]);
    expect(p.quotedPrice).toBe(99999);
  });
  it("freezes an immutable allowlisted customer version", () => {
    const p = initialOperationalProposal();
    p.operations = {
      ...operations(p),
      internalNote: "TOP SECRET",
      notes: [
        { id: "private", at: new Date().toISOString(), text: "TEAM SECRET" },
      ],
    };
    p.days[0].services[0].vendorName = "PRIVATE SUPPLIER";
    p.days[0].services[0].internalNote = "SECRET COST NOTE";
    const v = freeze(p);
    const frozenTitle = v.document.title;
    const frozenPrice = v.document.quotedPrice;
    p.title = "Edited after issue";
    p.days[0].services[0].price = 999999;
    expect(v.document.title).toBe(frozenTitle);
    expect(v.document.quotedPrice).toBe(frozenPrice);
    expect(JSON.stringify(v.document)).not.toMatch(
      /TOP SECRET|TEAM SECRET|PRIVATE SUPPLIER|SECRET COST NOTE|operations|pricing|requirements/,
    );
    expect(customerDocument(p).quotedPrice).toBe(quoteFor(p).total);
  });
  it("validates room allocation and nested stored data; preserves invalid storage", () => {
    const p = initialOperationalProposal();
    p.operations!.rooms[0].adults = 1.5;
    expect(readiness(p).join(" ")).toMatch(/whole/);
    expect(isOperationalProposal(p)).toBe(false);
    localStorage.setItem(operationsStorageKey, '{"broken":true}');
    expect(loadOperations().recovered).toBe(true);
    expect(localStorage.getItem(operationsStorageKey)).toBe('{"broken":true}');
  });
});
