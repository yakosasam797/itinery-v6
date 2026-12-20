import { Readable } from "node:stream";
import type { Connect, ViteDevServer } from "vite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proposalLApi } from "../../../proposal-l-api";
import { createDraftBooking, customerDocument, details, freeze, operations, readiness, shareableCommercialOptionIds, withVersionResponse } from "../l-model";
import { sharedCustomerDocument } from "../l-sharing";
import type { AssignedRoom, CustomerProposalDocument, OperationalProposal } from "../l-types";
import { accommodationWorksheet } from "../route-first/journey/arrangement-model";
import { editAccommodationCell } from "../route-first/journey/inline-arrangement-model";
import { addTier, forkService } from "../v4b/tiers-model";
import { roomPlanOf, type StayRoomChoice } from "../v4e/rooms-model";
import { nRajasthanProposal } from "../v4n/n-demo";
import { setDetailedSelling } from "../v4p/detailed";
import { applyStayRoomPlan, roomSetupIssue } from "../v4p/stay-rooms";
import { qRajasthanProposal } from "../v4q/demo";
import { rRajasthanProposal } from "../v4r/demo";
import { priceDraftForTest } from "../v4r/quote-test-fixture";
import { commercialServiceSignature, commercialSummary, copyCommercialOption, setCommercialManual, setCommercialPrice, setCommercialRate } from "./commercial";

const standard = "base";
const premium = "premium";
const supplier = "Private Jaipur DMC";
const note = "Confirmed in supplier WhatsApp RFQ-5891";

const files = vi.hoisted(() => new Map<string, string>());
vi.mock("node:fs/promises", () => ({
  mkdir: vi.fn(),
  readFile: (path: string) => {
    if (files.has(path)) return files.get(path);
    throw Object.assign(new Error("File does not exist"), { code: "ENOENT" });
  },
  writeFile: (path: string, contents: string) => files.set(path, contents),
  rename: (from: string, to: string) => {
    files.set(to, files.get(from)!);
    files.delete(from);
  },
}));

function proposalRequestHandler() {
  let handle!: Connect.NextHandleFunction;
  const configure = proposalLApi().configureServer;
  if (typeof configure !== "function") throw new Error("Missing local proposal middleware.");
  configure.call({} as ThisParameterType<typeof configure>, {
    config: { base: "/" }, middlewares: { use: (middleware: Connect.NextHandleFunction) => { handle = middleware; } },
  } as ViteDevServer);
  return (url: string, body?: unknown) => new Promise<{ status: number; location?: string; json: Record<string, unknown> }>((resolve, reject) => {
    const req = Object.assign(Readable.from(body === undefined ? [] : [JSON.stringify(body)]), {
      method: body === undefined ? "GET" : "POST", url, headers: { host: "localhost" },
    });
    const headers = new Map<string, string>();
    const res = {
      statusCode: 200,
      setHeader: (name: string, value: string) => headers.set(name, value),
      end: (value?: string) => resolve({ status: res.statusCode, location: headers.get("Location"), json: value ? JSON.parse(value) : {} }),
    };
    handle(req as unknown as Parameters<Connect.NextHandleFunction>[0], res as unknown as Parameters<Connect.NextHandleFunction>[1], reject);
  });
}

function proposal() {
  return {
    ...nRajasthanProposal(),
    terms: "The final package balance is due before travel.",
    inclusions: "Private transfers and meals listed in the itinerary.",
  };
}

function pricedStandard(p: OperationalProposal) {
  const required = p.days.flatMap(({ services }) => services.filter(({ optional }) => !optional));
  for (const { id } of required) {
    p = { ...p, ...setCommercialManual(p, standard, id, { supplier, currency: "INR", amount: 1550, note }) };
  }
  const hotel = required.find(({ type }) => type === "Stay")!;
  p = { ...p, ...setCommercialRate(p, standard, hotel.id, {
    supplier, cardId: "private-card", cardName: "Private Hotel Tariff", revision: 2, amount: 18900,
    currency: "INR", lines: [{ label: "Private season", amount: 18900 }], signature: commercialServiceSignature(p, hotel.id)!,
  }) };
  p = { ...p, ...setCommercialManual(p, standard, hotel.id, { supplier, currency: "INR", amount: 18300.5, note }) };
  return { ...p, ...setCommercialPrice(p, standard, { mode: "package", amount: 85000, taxPercent: 5 }) };
}

beforeEach(() => {
  files.clear();
  const stored = new Map<string, string>();
  vi.stubGlobal("location", { search: "?version=z" });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
  vi.stubGlobal("dispatchEvent", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe("proposal option publication and booking", () => {
  it("keeps rooms grouped and publishes only reconciled package totals per family in V5 G", async () => {
    vi.stubGlobal("location", { search: "?version=ah" });
    let draft = proposal();
    const hotel = draft.days[0].services.find(({ type }) => type === "Stay")!;
    const transfer = draft.days[0].services.find(({ type }) => type === "Transfer")!;
    const roomPlan: (AssignedRoom & StayRoomChoice)[] = [
      { id: "first", travellerIds: ["first-adult", "child"], childBeds: { child: "With bed" as const }, roomTypeName: "Deluxe", familyId: "first" },
      { id: "second-family", travellerIds: ["third-adult", "fourth-adult", "infant"], childBeds: {}, roomTypeName: "Standard", familyId: "second" },
      { id: "second-room", travellerIds: ["second-adult"], childBeds: {}, roomTypeName: "Deluxe", familyId: "first" },
    ];
    draft = {
      ...draft, travelers: 6, children: 1, infants: 1, rooms: 3,
      days: draft.days.map((day, index) => ({ ...day, services: index === 0 ? [hotel, transfer] : [] })),
      operations: { ...operations(draft), facts: {}, rateQuotes: {} },
      l: {
        ...details(draft), billing: "lead", selections: {},
        families: [{ id: "first", name: "Mehta family" }, { id: "second", name: "Patel family" }],
        party: { adults: 4, children: 1, infants: 1 },
        rooms: roomPlan,
        travellers: [
          { id: "first-adult", name: "Private Guest Alpha", age: 30, category: "Adult", familyId: "first", needs: "" },
          { id: "second-adult", name: "", age: 30, category: "Adult", familyId: "first", needs: "" },
          { id: "child", name: "", age: 8, category: "Child", familyId: "first", needs: "" },
          { id: "third-adult", name: "", age: 30, category: "Adult", familyId: "second", needs: "" },
          { id: "fourth-adult", name: "", age: 30, category: "Adult", familyId: "second", needs: "" },
          { id: "infant", name: "", age: 1, category: "Infant", familyId: "second", needs: "" },
        ],
      },
    };
    draft = applyStayRoomPlan(draft, hotel.id, roomPlan);
    expect(roomSetupIssue(draft, roomPlan, new Set(), true)).toBeUndefined();
    const crossed = [{ ...roomPlan[0], travellerIds: ["first-adult", "third-adult"] }];
    expect(roomSetupIssue(draft, crossed, new Set())).toMatch(/same family/);
    const row = accommodationWorksheet(draft, draft).rows.find(({ service }) => service?.id === hotel.id)!;
    expect(() => editAccommodationCell(draft, standard, row, "rooms", "1")).toThrow(/at least one room for each family/);
    const merged = editAccommodationCell(draft, standard, row, "rooms", "2")!.proposal;
    expect(roomPlanOf(merged, hotel)?.map(({ travellerIds }) => travellerIds)).toEqual([
      ["first-adult", "child", "second-adult"], ["third-adult", "fourth-adult", "infant"],
    ]);

    draft = { ...draft, ...setCommercialManual(draft, standard, hotel.id, { supplier, currency: "INR", amount: 3001.25, note }) };
    draft = { ...draft, ...setCommercialManual(draft, standard, transfer.id, { supplier, currency: "INR", amount: 2000.83, note }) };
    draft = { ...draft, ...setCommercialPrice(draft, standard, { mode: "package", amount: 100001, gstBasis: "exclusive", taxPercent: 5 }) };
    const doc = customerDocument(draft);
    const tier = doc.tiers?.find(({ id }) => id === standard)!;
    expect(tier.priceBreakdown).toMatchObject({ fixed: true, total: 105001, travellers: [], shares: [], parts: [],
      familyShares: [
        { familyId: "first", beforeTax: 64001, tax: 3200, total: 67201, travellerIds: [], parts: {} },
        { familyId: "second", beforeTax: 36000, tax: 1800, total: 37800, travellerIds: [], parts: {} },
      ],
    });
    expect(tier.stays[0].roomsByFamily?.map(({ name, rooms }) => [name, rooms.length])).toEqual([["Mehta family", 2], ["Patel family", 1]]);
    expect(tier.payments.payers.map(({ total }) => total)).toEqual([105001]);
    for (const secret of ["Private Guest Alpha", supplier, note, "3001.25", "2000.83"]) expect(JSON.stringify(doc)).not.toContain(secret);

    const send = proposalRequestHandler();
    const request = { proposalId: draft.id, versionId: "family-package", number: 1, expires: "2099-01-01", variant: "B", version: "ab" };
    const invalid = structuredClone(doc);
    invalid.tiers![0].priceBreakdown.familyShares![0].total++;
    expect(await send("/api/proposal-l/publish", { ...request, document: invalid })).toMatchObject({ status: 400 });
    const published = await send("/api/proposal-l/publish", { ...request, document: doc });
    expect(published).toMatchObject({ status: 201 });
    const offer = await send(`/api/proposal-l/${String(published.json.token)}`);
    expect(offer.json.document).toMatchObject({ tiers: [{ priceBreakdown: { familyShares: tier.priceBreakdown.familyShares } }] });
    vi.stubGlobal("location", { search: "?version=ag" });
    expect(customerDocument(draft).tiers?.[0].priceBreakdown.familyShares).toBeUndefined();
  });

  it("shows package prices in draft and publishes only the ready options", () => {
    let p = addTier(proposal(), { id: premium, name: "Premium" });
    expect(readiness(p)).toContain("Standard: 10 services need pricing in Costing.");
    expect(() => freeze(p)).toThrow("services need pricing");

    p = { ...pricedStandard(p), recommendedTierId: premium };
    const draft = customerDocument(p);
    expect(draft.tiers?.map(({ id, priceBreakdown }) => [id, priceBreakdown.status])).toEqual([[standard, "ready"], [premium, "pending"]]);
    expect(readiness(p, { tierId: premium })).toEqual(["10 services need pricing in Costing."]);
    expect(shareableCommercialOptionIds(p)).toEqual([standard]);

    const version = freeze(p);
    expect(version.document.tiers?.map(({ id, recommended }) => [id, recommended])).toEqual([[standard, true]]);
    expect(version.document.customerQuote).toEqual({ itinerary: 80952, tax: 4048, total: 85000 });
    expect(version.document.priceBreakdown).toMatchObject({ status: "ready", fixed: true, parts: [], shares: [] });
    expect(version.document.days.every(({ services }) => services.every((service) => service.price === 0))).toBe(true);
    expect(version.document.days[0].plan?.length).toBeGreaterThan(0);
    const publicCopy = JSON.stringify(version.document);
    for (const privateValue of [supplier, note, "18300.5", "18900", "Private Hotel Tariff", "Private season", "commercialOptions", "internalNote", "supplierTotal"]) {
      expect(publicCopy).not.toContain(privateValue);
    }
    expect(() => withVersionResponse(version, {
      status: "Accepted", name: "Nikhil", note: "", at: version.created, tierId: premium,
    })).toThrow("Choose a priced option");
    expect(Object.keys(version.commercial!.proposal.commercialOptions!)).toEqual([standard]);
  });

  it("books only the accepted option and isolates its negotiated quote from later revisions", () => {
    const base = pricedStandard(proposal());
    let p = copyCommercialOption(base, addTier(base, { id: premium, name: "Premium" }), standard, premium);
    const hotel = p.days[0].services.find(({ type }) => type === "Stay")!;
    const fork = forkService(p, hotel.id, premium);
    p = {
      ...fork.proposal,
      days: fork.proposal.days.map((day) => ({ ...day, services: day.services.map((item) =>
        item.id === fork.service.id ? { ...item, title: "Amber View Palace" } : item) })),
    };
    expect(commercialSummary(p, premium).missing).toBe(1);
    expect(commercialSummary(p, standard).sellingTotal).toBe(85000);
    p = { ...p, ...setCommercialManual(p, premium, fork.service.id, { supplier, currency: "INR", amount: 28300, note }) };
    p = { ...p, ...setCommercialPrice(p, premium, { mode: "package", amount: 102000 }) };

    const sent = freeze(p);
    expect(sent.document.tiers?.map(({ quote }) => quote.total)).toEqual([85000, 102000]);
    expect(sent.document.tiers?.[1].differsFrom).toContain("Jaipur: Amber View Palace");
    const accepted = withVersionResponse(sent, { status: "Accepted", name: "Nikhil", note: "", at: sent.created, tierId: premium });
    const revisionSource = { ...p, operations: { ...operations(p), versions: [accepted] } };
    const revision = { ...revisionSource, ...setCommercialManual(revisionSource, premium, fork.service.id, { supplier, currency: "INR", amount: 30200 }) };
    expect(freeze(revision)).toMatchObject({ number: 2, parentVersionId: sent.id });
    expect(accepted.commercial?.proposal.commercialOptions?.[premium].lines[fork.service.id].manual?.amount).toBe(28300);

    // Booking must use the stored agreement when opened away from the O preview.
    vi.stubGlobal("location", { search: "?version=y" });
    const booking = createDraftBooking(revision, accepted);
    expect(booking.snapshot.sellingTotal).toBe(102000);
    expect(booking.snapshot.proposal.tiers?.map(({ id }) => id)).toEqual([premium]);
    expect(Object.keys(booking.snapshot.proposal.commercialOptions!)).toEqual([premium]);
    expect(booking.snapshot.proposal.days[0].services).toContainEqual(expect.objectContaining({ id: fork.service.id, cost: 28300, price: 0 }));
    expect(booking.snapshot.proposal.days[0].services).not.toContainEqual(expect.objectContaining({ id: hotel.id }));
    expect(commercialSummary(booking.snapshot.proposal, premium).state).toBe("priced");
    expect(createDraftBooking(revision, accepted)).toEqual(booking);
  });

  it("publishes and accepts only ready package options through the local customer API", async () => {
    const send = proposalRequestHandler();
    const p = pricedStandard(addTier(proposal(), { id: premium, name: "Premium" }));
    const version = freeze(p);
    const request = {
      proposalId: p.id, versionId: version.id, number: version.number, expires: version.expires,
      variant: "B", version: "z",
    };
    const invalid = await send("/api/proposal-l/publish", { ...request, document: customerDocument(p) });
    expect(invalid).toMatchObject({ status: 400, json: { error: "Only priced package options can be shared." } });

    const raw = structuredClone(version.document);
    raw.days[0].services[0].price = 43210;
    const published = await send("/api/proposal-l/publish", { ...request, document: { ...raw, commercial: version.commercial } });
    expect(published.status).toBe(201);
    const token = String(published.json.token);
    const compactLink = await send(`/t/${token}`);
    expect(compactLink).toMatchObject({ status: 302, location: `/proposal.html?version=z&share=${token}` });

    const visible = await send(`/api/proposal-l/${token}`);
    const publicOffer = visible.json.document as CustomerProposalDocument;
    expect(publicOffer).toMatchObject({ tiers: [{ id: standard, quote: { total: 85000 } }] });
    expect(publicOffer.days[0].plan?.length).toBeGreaterThan(0);
    expect(publicOffer.days[0].services[0].price).toBe(0);
    expect(publicOffer).not.toHaveProperty("commercial");
    expect(JSON.stringify(publicOffer)).not.toContain(note);
    const response = { status: "Accepted", name: "Nikhil", termsAgreed: true };
    expect((await send(`/api/proposal-l/${token}/response`, { ...response, tierId: premium })).status).toBe(400);
    expect(await send(`/api/proposal-l/${token}/response`, { ...response, tierId: standard })).toMatchObject({
      status: 200, json: { status: "Accepted", tierId: standard },
    });
  });

  it("shares V4 P selling lines without cost data and books the accepted payment schedule", async () => {
    vi.stubGlobal("location", { search: "?version=aa" });
    const send = proposalRequestHandler();
    const draft = pricedStandard(proposal());
    const included = commercialSummary(draft, standard).services.filter(({ required }) => required);
    const subtotal = commercialSummary(draft, standard).preTaxTotal!;
    const charges = Object.fromEntries(included.map(({ service }, index) => [service.id, [{
      label: "Reviewed customer charge", amount: index ? 0 : subtotal,
    }]]));
    const p = { ...draft, ...setDetailedSelling(draft, standard, { mode: "detailed", charges }) };
    const version = freeze(p);
    const request = { proposalId: p.id, versionId: version.id, number: version.number, expires: version.expires, variant: "B", version: "aa" };
    const invalid = structuredClone(version.document);
    invalid.tiers![0].priceBreakdown.parts[0].items[0].rows[0].amount++;
    expect(await send("/api/proposal-l/publish", { ...request, document: invalid })).toMatchObject({
      status: 400, json: { error: "Only fully reconciled customer prices can be shared." },
    });
    const published = await send("/api/proposal-l/publish", {
      ...request, document: { ...version.document, commercial: version.commercial },
    });
    expect(published.status).toBe(201);
    const token = String(published.json.token);
    expect(await send(`/t/${token}`)).toMatchObject({ status: 302, location: `/proposal.html?version=aa&share=${token}` });
    const offer = (await send(`/api/proposal-l/${token}`)).json.document as CustomerProposalDocument;
    expect(offer.tiers?.[0].priceBreakdown.parts.flatMap(({ items }) => items).map(({ total }) => total).reduce((a, b) => a + b, 0)).toBe(subtotal);
    expect(JSON.stringify(offer)).not.toMatch(/Private Jaipur DMC|RFQ-5891|supplierTotal|commercialOptions/);
    const response = await send(`/api/proposal-l/${token}/response`, { status: "Accepted", name: "Nikhil", termsAgreed: true, tierId: standard });
    expect(response.status).toBe(200);
    const accepted = withVersionResponse(version, { status: "Accepted", name: "Nikhil", note: "", at: String(response.json.at), tierId: standard });
    expect(createDraftBooking(p, accepted).snapshot.customerPayments?.payers[0].total).toBe(85000);
  });

  it("publishes the reviewed Q package groups and custom terms with the customer version", async () => {
    vi.stubGlobal("location", { search: "?version=ab" });
    const send = proposalRequestHandler();
    const customTerms = [{ id: "documents", title: "Travel documents", content: "Bring photo identification." }];
    const p = { ...qRajasthanProposal(), customTerms, customerLayout: "journey-rajasthan" as const };
    const version = freeze(p);
    const request = { proposalId: p.id, versionId: version.id, number: version.number, expires: version.expires, variant: "B", version: "ab" };
    const invalid = structuredClone(version.document);
    const pkg = invalid.tiers![0].priceBreakdown.parts.flatMap(({ items }) => items).find(({ coveredServiceIds }) => coveredServiceIds?.length)!;
    pkg.coveredServiceIds!.pop();
    expect((await send("/api/proposal-l/publish", { ...request, document: invalid })).status).toBe(400);

    const published = await send("/api/proposal-l/publish", { ...request, document: version.document });
    expect(published.status).toBe(201);
    const offer = (await send(`/api/proposal-l/${published.json.token}`)).json.document as CustomerProposalDocument;
    expect(offer.customTerms).toEqual(customTerms);
    expect(offer.tiers?.map(({ quote }) => quote.total)).toEqual([568260, 1479450]);
    expect(JSON.stringify(offer)).not.toMatch(/sellingPackage|supplierTotal|commercialOptions/);
  });

  it.each(["ag", "ah"])("omits Bank details from V5 %s customer copies while keeping payment terms", (variant) => {
    const bank = { id: "bank", title: "  Bank  Details  ", content: "Account instructions for an earlier draft." };
    const documents = { id: "documents", title: "Travel documents", content: "Bring photo identification." };
    const paymentTerms = "Quote the proposal reference when making a payment.";
    const p = { ...qRajasthanProposal(), customTerms: [bank, documents], paymentTerms };

    vi.stubGlobal("location", { search: "?version=ab" });
    const earlier = freeze(p).document;
    const earlierTerms = [{ ...bank, title: "Bank Details" }, documents];
    expect(sharedCustomerDocument(earlier).customTerms).toEqual(earlierTerms);

    vi.stubGlobal("location", { search: `?version=${variant}` });
    const draft = customerDocument(p);
    const frozen = freeze(p).document;
    for (const doc of [draft, frozen, sharedCustomerDocument(earlier)]) {
      expect(doc.customTerms).toEqual([documents]);
      expect(doc.terms).toContain(paymentTerms);
      expect(doc.tiers?.[0].customerTerms?.terms).toContain(paymentTerms);
      expect(doc.tiers?.[0].payments.payers[0].steps.length).toBeGreaterThan(0);
    }
    expect(p.customTerms).toEqual([bank, documents]);
    expect(earlier.customTerms).toEqual(earlierTerms);
  });

  it("checks the dedicated V5 F and G payment and cancellation fields when general terms are empty", () => {
    const cancellation = { id: "cancellation", title: "Cancellation policy", content: "Contact us to cancel." };
    const draft = { ...qRajasthanProposal(), terms: "", paymentTerms: "Use the proposal reference.", customTerms: [cancellation] };
    const options = { tierId: "comfort" };
    const v5Issue = "Add payment and cancellation terms in Proposal content.";
    for (const version of ["ag", "ah"]) {
      vi.stubGlobal("location", { search: `?version=${version}` });
      expect(readiness(draft, options)).not.toContain(v5Issue);
      expect(readiness({ ...draft, paymentTerms: " " }, options)).toContain(v5Issue);
      const hiddenCancellation = [{ ...cancellation, id: "blank", content: " " }, cancellation];
      expect(readiness({ ...draft, customTerms: hiddenCancellation }, options)).toContain(v5Issue);
      expect(readiness({ ...draft, terms: "Existing booking terms.", customTerms: [] }, options)).not.toContain(v5Issue);
    }
    vi.stubGlobal("location", { search: "?version=ab" });
    expect(readiness(draft, options)).toContain("Add payment and cancellation terms in Inclusions & terms.");
  });

  it("freezes separate GST and option TCS, and reconciles both family payments", async () => {
    vi.stubGlobal("location", { search: "?version=ac" });
    const send = proposalRequestHandler();
    const r = priceDraftForTest(rRajasthanProposal());
    const overseas = {
      ...r,
      l: { ...r.l!, billing: "per-family" as const },
      requirements: { ...r.requirements!, destinationType: "International" as const },
    };
    const comfort = overseas.recommendedTierId!;
    const basePrice = overseas.commercialOptions![comfort].price!;
    const premiumPrice = overseas.commercialOptions![premium].price!;
    const baseTcs = { ...overseas, ...setCommercialPrice(overseas, comfort, { ...basePrice, tcsPercent: 2 }) };
    const p = { ...baseTcs, ...setCommercialPrice(baseTcs, premium, { ...premiumPrice, tcsPercent: 0 }) };
    const version = freeze(p);
    const [first, second] = version.document.tiers!;
    expect(first.quote).toEqual({ itinerary: 541200, tax: 27060, total: 568260 });
    expect(first.priceBreakdown.tcsByFamily).toEqual(Object.fromEntries(first.priceBreakdown.familyShares!.map(({ familyId, total }) =>
      [familyId, Math.round(total * 0.02)])));
    const tcs = first.priceBreakdown.tcs!;
    expect(tcs.amount).toBe(Object.values(first.priceBreakdown.tcsByFamily!).reduce((total, amount) => total + amount, 0));
    expect(first.payments.payers.map(({ total, tcs: payerTcs, pays }) => total + payerTcs === pays)).toEqual([true, true]);
    expect(first.payments.payers.reduce((total, payer) => total + payer.pays, 0)).toBe(tcs.payable);
    expect(second.priceBreakdown.tcs).toBeUndefined();
    expect(commercialSummary(p, premium).defaultTcsRate).toBe(2);

    const request = { proposalId: p.id, versionId: version.id, number: version.number, expires: version.expires, variant: "B", version: "ab" };
    const invalid = structuredClone(version.document);
    invalid.tiers![0].priceBreakdown.tcs!.payable += 1;
    expect((await send("/api/proposal-l/publish", { ...request, document: invalid })).status).toBe(400);
    const published = await send("/api/proposal-l/publish", { ...request, document: version.document });
    expect(published.status).toBe(201);
    const offer = (await send(`/api/proposal-l/${published.json.token}`)).json.document as CustomerProposalDocument;
    expect(offer.tiers?.[0].priceBreakdown.tcs).toEqual(tcs);
    expect(offer.tiers?.[1].priceBreakdown.tcs).toBeUndefined();
    expect(JSON.stringify(offer)).not.toMatch(/agency-data|Private supplier/);
  });
});
