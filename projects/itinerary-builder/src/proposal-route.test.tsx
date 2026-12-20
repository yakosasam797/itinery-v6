import { describe, expect, it } from "vitest";
import {
  newDay,
  validRoute,
  type ProposalRoute,
} from "../site/src/proposal/direction-model";
import {
  applyProposalRoute,
  routeFor,
  routeMatchesDays,
  routeNights,
  reconcileRouteDays,
} from "../site/src/proposal/proposal-route-model";
import {
  initialOperationalProposal,
  isOperationalProposal,
  operations,
} from "../site/src/proposal/operations-model";
import {
  commitDayContent,
  savedActivities,
} from "../site/src/proposal/day-content-model";

const route = (): ProposalRoute => ({
  startCity: "Delhi",
  endCity: "Srinagar",
  stops: [
    { id: "sri", city: "Srinagar", nights: 2 },
    { id: "gul", city: "Gulmarg", nights: 2 },
    { id: "pah", city: "Pahalgam", nights: 1 },
  ],
});

describe("Proposal routes", () => {
  it("preserves origin and return endpoints when staff edit local day places", () => {
    const p = initialOperationalProposal();
    const saved = {
      startCity: "Bengaluru",
      endCity: "Bengaluru",
      stops: [
        { id: "sem", city: "Seminyak", nights: 3 },
        { id: "ubud", city: "Ubud", nights: 3 },
      ],
    };
    const applied = { ...p, ...applyProposalRoute(p, saved, "2027-01-17") };
    const days = applied.days.map((d, i) => ({
      ...d,
      location: i === 6 ? "Ubud" : d.location,
    }));
    const reconciled = reconcileRouteDays(saved, days);
    expect(reconciled.startCity).toBe("Bengaluru");
    expect(reconciled.endCity).toBe("Bengaluru");
    expect(reconciled.finalDayCity).toBe("Ubud");
    expect(reconciled.stops.map((s) => [s.city, s.nights])).toEqual([
      ["Seminyak", 3],
      ["Ubud", 3],
    ]);
    expect(routeMatchesDays(reconciled, days)).toBe(true);
    expect(routeFor({ ...applied, days, route: reconciled })).toEqual(
      reconciled,
    );
    const reSaved = {
      ...applied,
      days,
      ...applyProposalRoute({ ...applied, days }, reconciled, applied.start),
    };
    expect(reSaved.days.at(-1)!.location).toBe("Ubud");
    expect(reSaved.route!.endCity).toBe("Bengaluru");
    expect(saved).not.toHaveProperty("finalDayCity");
  });
  it("infers overnight stops from existing days without changing a saved record", () => {
    const p = initialOperationalProposal(),
      before = JSON.stringify(p);
    const inferred = routeFor(p);
    expect(routeNights(inferred)).toBe(p.days.length - 1);
    expect(routeMatchesDays(inferred, p.days)).toBe(true);
    expect(JSON.stringify(p)).toBe(before);
  });
  it("maps nights to dates while retaining day identities, existing services, rates, and version history", () => {
    const p = initialOperationalProposal(),
      before = structuredClone(p);
    const next = { ...p, ...applyProposalRoute(p, route(), "2027-01-10") };
    expect(next.days.map((d) => d.location)).toEqual([
      "Srinagar",
      "Srinagar",
      "Gulmarg",
      "Gulmarg",
      "Pahalgam",
      "Srinagar",
    ]);
    expect(next.days.slice(0, p.days.length).map((d) => d.id)).toEqual(
      p.days.map((d) => d.id),
    );
    expect(next.days.slice(0, p.days.length).map((d) => d.services)).toEqual(
      p.days.map((d) => d.services),
    );
    expect(next.operations!.rates).toEqual(p.operations!.rates);
    expect(next.operations!.versions).toEqual(p.operations!.versions);
    expect(next.operations!.ratesReviewed).toBe(false);
    expect(next.route).toEqual(route());
    expect(next.destination).toBe("Srinagar → Gulmarg → Pahalgam");
    expect(isOperationalProposal(next)).toBe(true);
    expect(p).toEqual(before);
  });
  it("blocks shortening populated days, but permits trimming blank dates and bounds service spans", () => {
    const p = initialOperationalProposal();
    const shorter = {
      ...route(),
      stops: [{ id: "sri", city: "Srinagar", nights: 1 }],
    };
    expect(() => applyProposalRoute(p, shorter, p.start)).toThrow(
      /have content/,
    );
    p.days = Array.from({ length: 6 }, () => newDay("Srinagar"));
    const next = { ...p, ...applyProposalRoute(p, shorter, p.start) };
    expect(next.days).toHaveLength(2);
    expect(next.days[0].id).toBe(p.days[0].id);
  });
  it("rejects invalid cities, night counts, duplicate stop ids, dates and corrupt saved routes", () => {
    const p = initialOperationalProposal();
    for (const nights of [-1, 0.5, 60, NaN]) {
      expect(
        validRoute({
          ...route(),
          stops: [{ id: "sri", city: "Srinagar", nights }],
        }),
      ).toBe(false);
    }
    expect(
      validRoute({ ...route(), stops: [{ id: "sri", city: "", nights: 1 }] }),
    ).toBe(false);
    expect(
      validRoute({ ...route(), stops: [route().stops[0], route().stops[0]] }),
    ).toBe(false);
    expect(validRoute({ ...route(), stops: [null] })).toBe(false);
    expect(() => applyProposalRoute(p, route(), "2027-02-30")).toThrow(
      /departure date/,
    );
    expect(isOperationalProposal({ ...p, route: { stops: [] } })).toBe(false);
    p.route = route();
    expect(routeMatchesDays(routeFor(p), p.days)).toBe(true);
    expect(routeFor(p)).not.toEqual(p.route);
  });
});

describe("Day highlight editing", () => {
  it("keeps saved rates, independent service identities, and prunes removed highlight metadata", () => {
    const p = initialOperationalProposal(),
      before = structuredClone(p);
    const activity = savedActivities([p])[0];
    const day = structuredClone(p.days[1]);
    const removed = day.services.find((s) => s.type === "Experience")!;
    p.operations = {
      ...operations(p),
      rates: { ...operations(p).rates, [removed.id]: "Priced" },
      facts: { [removed.id]: { ...activity.facts!, startDay: 2, endDay: 2 } },
    };
    const service = {
      ...structuredClone(activity.service),
      id: "new-highlight",
    };
    day.services = [service];
    const patch = commitDayContent(p, day, day.id, 1, {
      [service.id]: { ...activity, rate: "Included at no charge" },
    });
    expect(patch.days![1].services[0].id).toBe("new-highlight");
    expect(patch.operations!.rates[service.id]).toBe("Included at no charge");
    expect(patch.operations!.facts[service.id].startDay).toBe(2);
    expect(patch.operations!.rates[removed.id]).toBeUndefined();
    expect(patch.operations!.facts[removed.id]).toBeUndefined();
    expect(before.days[1]).not.toEqual(day);
    expect(p.days[1]).toEqual(before.days[1]);
  });
});
