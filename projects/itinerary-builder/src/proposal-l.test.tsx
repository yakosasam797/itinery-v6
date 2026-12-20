import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LInventory } from "../site/src/proposal/l-panels";
import {
  applyBaliPlan,
  createDraftBooking,
  customerDocument,
  details,
  freeze,
  initialOperationalProposal,
  operations,
  partyIssues,
  partyPatch,
  quoteFor,
  readiness,
  versionAvailable,
  type OperationalProposal,
} from "../site/src/proposal/l-model";
import {
  addInventoryLine,
  applySelection,
  calculateRate,
  defaultSelection,
  inventoryOfferings,
  readInventory,
  saveInventory,
  seedInventory,
  validInventory,
  validInventoryImage,
} from "../site/src/proposal/l-inventory";
import {
  orderedServices,
  serviceStartTime,
} from "../site/src/proposal/service-order";
const ready = () => {
  const p = applyBaliPlan(initialOperationalProposal());
  p.operations = { ...operations(p), ratesReviewed: true };
  return p;
};
beforeEach(() => localStorage.clear());
describe("L vendor pricing and accepted snapshots", () => {
  it("saves sample vendor edits with relative photos and explains invalid photo URLs", async () => {
    const user = userEvent.setup();
    const edit = () =>
      user.click(screen.getAllByRole("button", { name: "Edit service and rate card" })[0]);
    const photo = () => screen.getByLabelText("Hotel / service photo URL");
    const rate = () =>
      within(screen.getByRole("group", { name: "Tier 2" })).getByLabelText("room Rate");
    const save = () =>
      user.click(screen.getByRole("button", { name: "Save service and rate card" }));
    const editor = render(<LInventory />);

    await edit();
    expect(photo()).toHaveValue("/proposal-media/stay.jpg");
    await user.clear(photo());
    await user.type(photo(), "not a URL");
    await save();
    expect(screen.getByRole("alert")).toHaveTextContent("relative asset path");
    expect(photo()).toHaveFocus();
    await user.clear(photo());
    await user.type(photo(), "/proposal-media/stay.jpg");
    await user.clear(rate());
    await user.type(rate(), "8100");
    await save();
    expect(screen.getByText("Stay · Seminyak · RC-L-sem-resort · v2", { exact: true })).toBeVisible();

    editor.unmount();
    render(<LInventory />);
    await edit();
    expect(photo()).toHaveValue("/proposal-media/stay.jpg");
    expect(rate()).toHaveValue(8100);
  });

  it.each(["", "Vegetarian; proper extra bed", "Lit supplémentaire requis"])(
    "enforces the structured child bed independently of notes: %s",
    (needs) => {
      const p = ready(),
        child = details(p).travellers.find((t) => t.category === "Child")!;
      child.needs = needs;
      const stay = p.days[0].services.find((s) => s.type === "Stay")!;
      const selection = details(p).selections[stay.id];
      selection.childBeds = { [child.id]: "Without bed" };
      expect(readiness(p).join()).toMatch(/requires a proper bed/);
      expect(() => freeze(p)).toThrow(/requires a proper bed/);
      details(p).rooms.find((r) =>
        r.travellerIds.includes(child.id),
      )!.childBeds[child.id] = "Without bed";
      expect(readiness(p)).toEqual([]);
    },
  );
  it("orders new customer days by time, preserves explicit custom order and never mutates the commercial source", () => {
    const p = ready(),
      day = p.days[0],
      before = structuredClone(day.services);
    expect(day.services[0].time).toBe("14:00");
    const doc = customerDocument(p);
    expect(doc.days[0].services.map((s) => s.time)).toEqual([
      "09:00",
      "09:00",
      "14:00",
    ]);
    expect(day.services).toEqual(before);
    day.serviceOrder = "manual";
    expect(customerDocument(p).days[0].services.map((s) => s.id)).toEqual(
      day.services.map((s) => s.id),
    );
    expect(serviceStartTime(day.services)).toBe("09:00");
    expect(
      freeze(p).commercial!.proposal.days[0].services.map((s) => s.id),
    ).toEqual(before.map((s) => s.id));
  });
  it("keeps equal-time services stable and untimed services after the timed plan", () => {
    const list = [
      { id: "untimed", time: "" },
      { id: "late", time: "14:00" },
      { id: "first", time: "09:00" },
      { id: "second", time: "09:00" },
    ];
    expect(orderedServices(list).map((s) => s.id)).toEqual([
      "first",
      "second",
      "late",
      "untimed",
    ]);
    expect(serviceStartTime([{ time: "Overnight" }, { time: "" }])).toBe("");
    expect(orderedServices(list, "manual")).toEqual(list);
  });
  it("accepts saved relative photos and http(s) sources but rejects unsupported URLs", () => {
    for (const value of [
      "",
      "/proposal-media/stay.jpg",
      "./stay.jpg",
      "https://example.com/stay.jpg",
    ])
      expect(validInventoryImage(value)).toBe(true);
    for (const value of [
      "javascript:alert(1)",
      "file:///private/photo.jpg",
      "//example.com/photo.jpg",
      "not a URL",
    ])
      expect(validInventoryImage(value)).toBe(false);
  });
  it("selects the costliest eligible tier and charges the child bed once for each night", () => {
    const p = initialOperationalProposal(),
      item = seedInventory()[0];
    const config = { ...defaultSelection(p, item, 1), endDay: 3 };
    const calc = calculateRate(p, config);
    expect(config.tierId).toBe("premium");
    expect(calc.issues).toEqual([]);
    expect(calc.net).toBe((7800 + 6500 + 1800) * 2);
    expect(calc.rows.filter((r) => r.label.includes("Aarav"))).toHaveLength(1);
    expect(calc.supplierTotal).toBe(36064);
    expect(calc.sell).toBe(40392);
  });
  it("prices the exact 2 adults and one child, two-night requirement", () => {
    let p = initialOperationalProposal();
    const guests = details(p).travellers.filter((t) => t.age !== 62),
      room = { ...details(p).rooms[0] };
    p = { ...p, ...partyPatch(p, guests, [room]) };
    const item = seedInventory()[0],
      calc = calculateRate(p, { ...defaultSelection(p, item, 1), endDay: 3 });
    expect(calc.net).toBe(19200);
    expect(calc.supplierTotal).toBe(21504);
    expect(calc.sell).toBe(24084);
  });
  it("blocks mismatched, expired and changed card provenance", () => {
    const p = initialOperationalProposal(),
      item = seedInventory()[0],
      config = defaultSelection(p, item, 1);
    expect(
      calculateRate(p, { ...config, cardId: "unrelated-card" }).issues.join(),
    ).toMatch(/rate card changed/);
    const expired = structuredClone(item);
    expired.rateCard.to = "2027-01-16";
    expect(calculateRate(p, config, [expired]).issues.join()).toMatch(
      /not valid/,
    );
    const wrong = structuredClone(item);
    wrong.rateCard.vendorId = "other-vendor";
    expect(validInventory([wrong])).toBe(false);
    expect(
      validInventory([
        item,
        {
          ...item,
          id: "duplicate",
          rateCard: {
            ...item.rateCard,
            id: "other-card",
            serviceId: "duplicate",
          },
        },
      ]),
    ).toBe(false);
  });
  it("requires unique room allocations and preserves the child bed requirement", () => {
    const p = initialOperationalProposal(),
      l = details(p),
      item = seedInventory()[0];
    l.rooms[1].travellerIds.push(l.travellers[3].id);
    expect(partyIssues(p).join()).toMatch(/exactly one/);
    l.rooms[1].travellerIds.pop();
    expect(
      calculateRate(p, {
        ...defaultSelection(p, item, 1),
        childBeds: { [l.travellers[3].id]: "Without bed" },
      }).issues.join(),
    ).toMatch(/proper bed/);
  });
  it("chooses a vehicle that holds all passengers and luggage and flags insufficient capacity", () => {
    const p = initialOperationalProposal(),
      item = seedInventory().find((s) => s.id === "bali-airport-seminyak")!,
      config = defaultSelection(p, item, 1);
    expect(config.tierId).toBe("van");
    expect(calculateRate(p, config).issues).toEqual([]);
    expect(
      calculateRate(p, { ...config, tierId: "car" }).issues.join(),
    ).toMatch(/luggage capacity/);
  });
  it("allows an unpriced quote draft without inventing supplier costs and blocks sending", () => {
    let p = initialOperationalProposal();
    const offering = {
      ...inventoryOfferings()[0],
      inventoryItemId: undefined,
      vendorName: "Awaiting supplier",
      title: "Requested custom hotel",
    };
    p = { ...p, ...addInventoryLine(p, offering, p.days[0].id) };
    const s = p.days[0].services[0];
    expect(s.price).toBe(0);
    expect(s.cost).toBe(0);
    expect(quoteFor(p).complete).toBe(false);
    expect(() => freeze(p)).toThrow(/quote|rates/);
  });
  it("keeps supplier identities, costs, margin and notes out of the customer document", () => {
    const p = ready();
    p.operations!.internalNote = "SECRET NOTE";
    const document = customerDocument(p),
      json = JSON.stringify(document);
    expect(
      document.days[0].services.find((s) => s.type === "Stay")?.customerStay
        ?.rooms,
    ).toBe(2);
    expect(json).toContain("Aarav Sharma (child age 8, with bed)");
    expect(json).toContain("single occupancy");
    for (const text of [
      "Bali Family Stays",
      "RC-L-",
      "SECRET NOTE",
      "supplierTotal",
      "selections",
      "markupPercent",
    ])
      expect(json).not.toContain(text);
  });
  it("captures fixed internal and customer versions, then creates a single booking despite changed live rates", () => {
    const p = ready();
    expect(readiness(p)).toEqual([]);
    const v = freeze(p);
    v.response = {
      status: "Accepted",
      name: "Rahul Sharma",
      note: "Looks good. Please proceed.",
      at: new Date().toISOString(),
    };
    const before = structuredClone(v.commercial!);
    const items = readInventory();
    items[0].rateCard.tiers[1].roomRate *= 2;
    items[0].rateCard.version++;
    saveInventory(items);
    const first = createDraftBooking(p, v),
      again = createDraftBooking(p, v);
    expect(again.id).toBe(first.id);
    expect(first.snapshot).toEqual(before);
    expect(first.snapshot.sellingTotal).toBe(v.document.quotedPrice);
    expect(first.snapshot.proposal.days[0].services[0].cost).toBeGreaterThan(0);
    expect(versionAvailable({ ...v, supersededBy: "v2" })).toBe(false);
  });
  it("replaces one hotel without resetting days or the party, recalculating cost and margin", () => {
    const p = ready(),
      stay = p.days[3].services.find((s) => s.type === "Stay")!,
      item = seedInventory().find((s) => s.id === "valley-retreat")!;
    const v1 = freeze(p),
      oldTotal = quoteFor(p).total;
    let changed = {
      ...p,
      ...applySelection(p, stay, defaultSelection(p, item, 4)),
    };
    expect(changed.days.map((d) => d.id)).toEqual(p.days.map((d) => d.id));
    expect(details(changed).travellers).toEqual(details(p).travellers);
    expect(quoteFor(changed).total).toBeGreaterThan(oldTotal);
    expect(quoteFor(changed).total).toBeLessThan(460000);
    expect(v1.document.quotedPrice).toBe(oldTotal);
    expect(quoteFor(changed).profit).toBeGreaterThan(0);
  });
  it("prices only named activity participants, allowing the senior to opt out", () => {
    const p = initialOperationalProposal(),
      item = seedInventory().find((s) => s.id === "culture-uluwatu")!,
      config = defaultSelection(p, item, 2);
    const result = calculateRate(p, {
      ...config,
      participantIds: details(p)
        .travellers.filter((t) => t.age !== 62)
        .map((t) => t.id),
    });
    expect(result.rows).toHaveLength(3);
    expect(result.net).toBe(4000);
  });
});
