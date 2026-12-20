import type { Plugin, Connect } from "vite";
import { randomBytes, createHash } from "node:crypto";
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { customerPreviewLayout } from "./src/proposal/customer-preview-layouts.ts";
import { isVariantB, round4Version } from "./src/proposal/variant.ts";
import { publicCustomerContact } from "./src/proposal/customer-contact.ts";
import { validateBrandKit } from "./src/brand/brand-storage.ts";
import { publicDayMedia, publicMediaUrl, publicPastGuests } from "./src/proposal/customer/customer-data.ts";
import { publicCoverPhotos } from "./src/proposal/customer/cover-content.ts";
import { publicWeatherOverride } from "./src/weather/weather-normals.ts";
import type { FrozenVersion } from "./src/proposal/l-types.ts";
import type { CustomerProposalDocument, CustomerTierView } from "./src/proposal/v4b/contracts.ts";
import { withVersionResponse } from "./src/proposal/v4b/version-response.ts";
import { publicPlan } from "./src/proposal/v4h/day-plan.ts";

// Local preview backend. Only sanitized customer documents enter this store.
const directory = fileURLToPath(new URL("../.local/", import.meta.url));
const path = directory + "proposal-l-shares.json";
type Response = NonNullable<FrozenVersion["response"]>;
type Offer = {
  token: string;
  proposalId: string;
  versionId: string;
  number: number;
  expires: string;
  document: CustomerProposalDocument;
  published: string;
  variantB?: boolean;
  variantO?: boolean;
  variantP?: boolean;
  variantQ?: boolean;
  revoked?: string;
  supersededBy?: string;
  response?: Response;
  hash: string;
};
let queue = Promise.resolve();
async function store(): Promise<Record<string, Offer>> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw e;
  }
}
async function write(data: Record<string, Offer>) {
  await mkdir(directory, { recursive: true });
  await writeFile(path + ".tmp", JSON.stringify(data), "utf8");
  await rename(path + ".tmp", path);
}
const pick = (value: any, keys: string[]) =>
  Object.fromEntries(
    keys.filter((k) => value?.[k] !== undefined).map((k) => [k, value[k]]),
  );
const rows = (value: unknown): any[] => Array.isArray(value) ? value : [];
const strings = (value: unknown) => rows(value).filter((item): item is string => typeof item === "string");
const scalarFields = (value: unknown, keys: string[]) => Object.fromEntries(
  Object.entries(pick(value, keys)).filter(([, field]) => ["string", "number", "boolean"].includes(typeof field)),
);
const numericFields = (value: unknown, keys: string[]) => Object.fromEntries(
  Object.entries(pick(value, keys)).filter(([, amount]) => typeof amount === "number" && Number.isFinite(amount)),
);
const publicFamilies = (value: unknown) => rows(value).map((family) => scalarFields(family, ["id", "name", "people"]));
const publicQuote = (value: unknown) => numericFields(value, ["itinerary", "tax", "total"]);

function publicDays(value: unknown, variantB: boolean, optionPricing = false, detailedPricing = false, authoredItinerary = false) {
  const fields = variantB ? scalarFields : pick;
  return rows(value).map((d) => ({
    ...fields(d, ["id", "title", "location", "description", "image"]),
    media: publicDayMedia(d.media),
    ...(optionPricing && { plan: publicPlan(d.plan, undefined, authoredItinerary) }),
    weatherOverride: publicWeatherOverride(d.weatherOverride),
    services: rows(d.services).map((s) => ({
      ...fields(s, ["id", "type", "title", "description", "time", "price", "pricePending", "image", "layout", "optional"]),
      ...(optionPricing && { price: 0, pricePending: s.optional === true && (!detailedPricing || s.pricePending === true) }),
      ...(s.customerStay && { customerStay: fields(s.customerStay, ["checkIn", "checkOut", "rooms", "roomType", "mealPlan"]) }),
    })),
  }));
}

function publicBreakdown(value: any, packageOnly = false, includeOptionalPrices = !packageOnly) {
  const partKeys = ["stays", "transfers", "activities", "flights", "visa", "other"];
  const share = (entry: any) => ({
    ...scalarFields(entry, ["beforeTax", "tax", "total"]),
    parts: numericFields(entry.parts, partKeys),
  });
  const families = publicFamilies(value?.families);
  const familyShares = rows(value?.familyShares).map((entry) => ({
    ...share(entry), ...scalarFields(entry, ["familyId"]), travellerIds: strings(entry.travellerIds),
  }));
  return {
    ...scalarFields(value, ["status", "fixed", "tripBeforeTax", "taxTotal", "total", "includedTaxNote", "roundingNote"]),
    pending: packageOnly ? [] : rows(value?.pending).map((entry) => scalarFields(entry, ["serviceId", "title"])),
    travellers: packageOnly ? [] : rows(value?.travellers).map((entry) => scalarFields(entry, ["id", "name", "kind", "age", "bed", "roomNote"])),
    shares: packageOnly ? [] : rows(value?.shares).map((entry) => ({ ...share(entry), ...scalarFields(entry, ["travellerId"]) })),
    families,
    familyShares: packageOnly ? (includeOptionalPrices && value?.fixed === true
      ? familyShares.map((entry) => ({ ...entry, parts: {}, travellerIds: [] })) : []) : familyShares,
    parts: packageOnly ? [] : rows(value?.parts).map((part) => ({
      ...scalarFields(part, ["part", "label", "total"]),
      items: rows(part.items).map((item) => ({
        ...scalarFields(item, ["serviceId", "part", "title", "when", "detail", "total", "sharedEqually"]),
        ...(Array.isArray(item.coveredServiceIds) && { coveredServiceIds: strings(item.coveredServiceIds) }),
        rows: rows(item.rows).map((entry) => ({ ...scalarFields(entry, ["text", "each", "amount"]), travellerIds: strings(entry.travellerIds) })),
      })),
    })),
    taxes: rows(value?.taxes).map((entry) => scalarFields(entry, ["id", "label", "ratePercent", "base", "amount"])),
    tcs: value?.tcs && scalarFields(value.tcs, ["ratePercent", "base", "amount", "payable"]),
    tcsByFamily: value?.tcsByFamily && numericFields(value.tcsByFamily, families.map(({ id }) => id)),
    optional: rows(value?.optional).map((entry) => ({
      ...scalarFields(entry, ["serviceId", "title"]),
      prices: !includeOptionalPrices || entry.prices === null ? null : rows(entry.prices).map((price) => scalarFields(price, ["who", "amount"])),
    })),
  };
}

function publicPayments(value: any) {
  const steps = (value: unknown) => rows(value).map((step) => ({
    ...scalarFields(step, ["label", "dueText", "dueDate", "amount", "tcs", "pays", "percentLabel"]),
    ...(step.due && { due: scalarFields(step.due, ["kind", "days", "date"]) }),
  }));
  return {
    billing: value?.billing === "per-family" ? "per-family" : "lead",
    payers: rows(value?.payers).map((payer) => ({
      ...scalarFields(payer, ["familyId", "name", "total", "tcs", "pays"]),
      steps: steps(payer.steps),
      ...(Array.isArray(payer.scheduledSteps) && { scheduledSteps: steps(payer.scheduledSteps) }),
    })),
  };
}

function publicTiers(value: unknown, optionPricing: boolean, detailedPricing: boolean, authoredItinerary: boolean) {
  return rows(value).slice(0, 4).map((tier) => ({
    ...scalarFields(tier, ["id", "name", "note", "recommended"]),
    quote: publicQuote(tier.quote),
    priceBreakdown: publicBreakdown(tier.priceBreakdown,
      optionPricing && (!detailedPricing || tier.priceBreakdown?.fixed === true), detailedPricing || !optionPricing),
    payments: publicPayments(tier.payments),
    stays: rows(tier.stays).map((stay) => ({
      ...scalarFields(stay, ["id", "anchor", "title", "location", "startDay", "endDay", "checkIn", "checkOut", "nights", "roomType", "mealPlan", "rooms"]),
      image: publicMediaUrl(stay.image) ?? "",
      familyRooms: rows(stay.familyRooms).map((room) => ({
        ...scalarFields(room, ["familyId", "name", "rooms"]), extraBeds: strings(room.extraBeds),
        ...(detailedPricing && Array.isArray(room.roomTypes) && { roomTypes: strings(room.roomTypes) }),
      })),
      ...(detailedPricing && {
        ...scalarFields(stay, ["tierGroup"]),
        photo: publicMediaUrl(stay.photo),
        roomsByFamily: rows(stay.roomsByFamily).map((family) => ({
          ...scalarFields(family, ["familyId", "name"]),
          rooms: rows(family.rooms).map((room) => scalarFields(room, ["type", "adults", "children", "infants", "withoutBed", "single"])),
          ...(Array.isArray(family.nights) && { nights: rows(family.nights).filter((day) => Number.isInteger(day) && day > 0) }),
        })),
      }),
    })),
    transport: rows(tier.transport).map((move) => ({
      ...scalarFields(move, ["id", "type", "day", "date", "time", "title", "detail", "description", "participants"]),
      ...(detailedPricing && {
        ...scalarFields(move, ["tierGroup"]), photo: publicMediaUrl(move.photo),
        ...(move.vehicle && { vehicle: scalarFields(move.vehicle, ["type", "seats", "bags", "ac"]) }),
      }),
    })),
    ...(Array.isArray(tier.days) && { days: publicDays(tier.days, true, optionPricing, detailedPricing, authoredItinerary) }),
    dayStays: Object.fromEntries(Object.entries(tier.dayStays ?? {}).filter(([day]) => /^\d+$/.test(day))
      .map(([day, stay]) => [day, stay === null ? null : scalarFields(stay, ["title", "anchor"])])),
    differsFrom: strings(tier.differsFrom),
    ...(detailedPricing && tier.customerTerms && {
      customerTerms: scalarFields(tier.customerTerms, ["inclusions", "exclusions", "terms", "followsPaymentSchedule"]),
    }),
  }));
}

function publicDocument(value: any, variantB: boolean, optionPricing: boolean, detailedPricing: boolean) {
  if (
    !value ||
    typeof value.title !== "string" ||
    !Array.isArray(value.days) ||
    !Number.isFinite(value.quotedPrice) ||
    value.quotedPrice <= 0
  )
    throw new Error("A complete customer document is required.");
  const result = pick(value, [
    "id",
    "title",
    "client",
    "destination",
    "start",
    "travelers",
    "rooms",
    "children",
    "infants",
    "intro",
    "cover",
    "inclusions",
    "exclusions",
    "terms",
    "kind",
    "kinds",
    "editMode",
    "quotedPrice",
    "updated",
  ]);
  result.status = "Ready";
  if (typeof value.customerLayout === "string") {
    result.customerLayout = customerPreviewLayout(value.customerLayout);
    const contact = publicCustomerContact(value.customerContact);
    if (contact) result.customerContact = contact;
    result.brandKit = value.brandKit ? validateBrandKit(value.brandKit) : undefined;
    const guests = publicPastGuests(value.pastGuests);
    if (guests.length) result.pastGuests = guests;
    if (Array.isArray(value.childAges)) result.childAges = value.childAges.slice(0, 50).filter((age: unknown) => typeof age === "number" && Number.isInteger(age) && age >= 0 && age < 18);
  }
  result.customerQuote = publicQuote(value.customerQuote);
  if (value.route)
    result.route = {
      ...pick(value.route, ["startCity", "endCity"]),
      stops: (value.route.stops || []).map((s: any) =>
        pick(s, ["id", "city", "nights"]),
      ),
    };
  const authoredItinerary = variantB && value.itineraryPresentation === "route-first";
  result.days = publicDays(value.days, variantB, optionPricing, detailedPricing, authoredItinerary);
  if (variantB) {
    Object.assign(result, scalarFields(value, ["coverHighlight", "destinationLine"]));
    if (authoredItinerary) {
      result.itineraryPresentation = "route-first";
      if (value.staffAuthoredDays === true) result.staffAuthoredDays = true;
      if (typeof value.paymentTerms === "string") result.paymentTerms = value.paymentTerms;
    }
    if (Array.isArray(value.coverPhotos)) result.coverPhotos = publicCoverPhotos(value.coverPhotos);
    const customTerms = rows(value.customTerms).flatMap((term) => {
      if (typeof term?.id !== "string" || typeof term.title !== "string" || typeof term.content !== "string") return [];
      const title = term.title.trim();
      const content = term.content.trim();
      return term.id && title && content ? [{ id: term.id, title, content }] : [];
    });
    if (customTerms.length) result.customTerms = customTerms;
    result.tiers = publicTiers(value.tiers, optionPricing, detailedPricing, authoredItinerary);
    result.families = publicFamilies(value.families);
    result.billing = value.billing === "per-family" ? "per-family" : "lead";
    result.leadName = typeof value.leadName === "string" ? value.leadName : value.client;
    if (value.priceBreakdown) result.priceBreakdown = publicBreakdown(value.priceBreakdown,
      optionPricing && (!detailedPricing || value.priceBreakdown.fixed === true), detailedPricing || !optionPricing);
  }
  // Incoming JSON is projected onto the fields of the customer document before storage.
  return result as unknown as CustomerProposalDocument;
}

const whole = (amount: number) => Number.isSafeInteger(amount) && amount >= 0;
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);

function verifiedSellingBreakdown(tier: CustomerTierView): boolean {
  const { quote, priceBreakdown: b } = tier;
  if (![quote.itinerary, quote.tax, quote.total].every(whole) || quote.itinerary + quote.tax !== quote.total ||
      b.tripBeforeTax !== quote.itinerary || b.taxTotal !== quote.tax || b.pending.length ||
      b.taxes.some(({ amount }) => !whole(amount)) || sum(b.taxes.map(({ amount }) => amount)) !== quote.tax ||
      b.optional.some(({ prices }) => prices?.some(({ who, amount }) => typeof who !== "string" || !who.trim() || !whole(amount))))
    return false;
  const tcs = b.tcs;
  if (tcs) {
    if (!Number.isFinite(tcs.ratePercent) || tcs.ratePercent <= 0 || tcs.ratePercent > 100 || tcs.base !== quote.total ||
        !whole(tcs.amount) || !whole(tcs.payable) || tcs.payable !== quote.total + tcs.amount) return false;
    if (b.tcsByFamily) {
      const shares = b.familyShares ?? [];
      if (!shares.length || Object.keys(b.tcsByFamily).length !== shares.length || shares.some(({ familyId, total }) =>
        b.tcsByFamily![familyId] !== Math.round(total * tcs.ratePercent / 100)) || sum(Object.values(b.tcsByFamily)) !== tcs.amount) return false;
    } else if (tcs.amount !== Math.round(quote.total * tcs.ratePercent / 100)) return false;
  } else if (b.tcsByFamily && Object.keys(b.tcsByFamily).length) return false;
  if (b.fixed === true) {
    if (b.parts.length || b.shares.length) return false;
    const shares = b.familyShares ?? [];
    if (!shares.length) return true;
    const families = new Set(b.families?.map(({ id }) => id));
    return shares.length === families.size && new Set(shares.map(({ familyId }) => familyId)).size === families.size &&
      shares.every(({ familyId, beforeTax, tax, total }) =>
        families.has(familyId) && [beforeTax, tax, total].every(whole) && beforeTax + tax === total) &&
      sum(shares.map(({ beforeTax }) => beforeTax)) === quote.itinerary &&
      sum(shares.map(({ tax }) => tax)) === quote.tax;
  }
  const lines = b.parts.flatMap(({ items }) => items);
  const serviceIds = lines.flatMap(({ serviceId, coveredServiceIds }) => [serviceId, ...(coveredServiceIds ?? [])]);
  const required = new Set(tier.days?.flatMap(({ services }) => services.filter(({ optional }) => !optional).map(({ id }) => id)));
  const people = new Set(b.travellers.map(({ id }) => id));
  const shares = new Map(b.shares.map((share) => [share.travellerId, share]));
  const familyShares = b.familyShares ?? [];
  if (familyShares.length) {
    const families = new Set(b.families?.map(({ id }) => id));
    const members = familyShares.flatMap(({ travellerIds }) => travellerIds);
    if (familyShares.length !== families.size || new Set(familyShares.map(({ familyId }) => familyId)).size !== families.size
      || members.length !== people.size || new Set(members).size !== people.size || familyShares.some((family) =>
        !families.has(family.familyId) || family.travellerIds.some((id) => !shares.has(id)) ||
        family.beforeTax !== sum(family.travellerIds.map((id) => shares.get(id)!.beforeTax)) ||
        family.tax !== sum(family.travellerIds.map((id) => shares.get(id)!.tax)) ||
        family.total !== family.beforeTax + family.tax))
      return false;
  }
  return serviceIds.length === required.size && new Set(serviceIds).size === required.size && serviceIds.every((id) => required.has(id)) &&
    lines.every((line) => whole(line.total) && line.rows.length && (!line.coveredServiceIds?.length || line.total > 0) &&
      sum(line.rows.map(({ amount }) => amount)) === line.total && line.rows.every(({ amount, text, travellerIds }) =>
        typeof text === "string" && text.trim() && whole(amount) && travellerIds.every((id) => people.has(id)))) &&
    b.parts.every(({ items, total }) => whole(total) && sum(items.map((item) => item.total)) === total) &&
    sum(b.parts.map(({ total }) => total)) === quote.itinerary &&
    b.shares.length === people.size && shares.size === people.size &&
    b.shares.every(({ travellerId, beforeTax, tax, total }) =>
      people.has(travellerId) && [beforeTax, tax, total].every(whole) && beforeTax + tax === total) &&
    sum(b.shares.map(({ beforeTax }) => beforeTax)) === quote.itinerary &&
    sum(b.shares.map(({ tax }) => tax)) === quote.tax;
}
function middleware(base = "/"): Connect.NextHandleFunction {
  return (req, res, next) => {
    const requestUrl = new URL(req.url || "/", "http://localhost");
    const shortLink = requestUrl.pathname;
    if (req.method === "GET" && shortLink.startsWith(`${base}t/`)) {
      const slug = shortLink.slice(`${base}t/`.length);
      const example = /^example\/([a-z-]+)$/.exec(slug);
      const token = /^[a-z\d_-]+$/i.test(slug) ? slug : undefined;
      if (example || token) {
        const redirect = async () => {
          const offer = token ? (await store())[token] : undefined;
          const variantB = isVariantB(requestUrl.searchParams) || Boolean(offer?.variantB);
          const query = example
            ? new URLSearchParams({ version: round4Version(requestUrl.searchParams), customerPreview: "1", examplePreview: customerPreviewLayout(example[1]) })
            : new URLSearchParams({ version: offer?.variantQ ? "ab" : offer?.variantP ? "aa" : offer?.variantO ? "z" : variantB ? "n" : "l", share: token! });
          if (variantB) for (const key of ["tier", "family"]) {
            const value = requestUrl.searchParams.get(key);
            if (value) query.set(key, value);
          }
          res.statusCode = 302;
          res.setHeader("Location", `${base}proposal.html?${query}`);
          res.end();
        };
        void redirect().catch(next);
        return;
      }
    }
    const prefix = [...new Set([`${base}api/proposal-l/`, "/api/proposal-l/"])].find((value) => req.url?.startsWith(value));
    if (!prefix) return next();
    const run = async () => {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      const reply = (status: number, data: unknown) => {
        res.statusCode = status;
        res.end(JSON.stringify(data));
      };
      try {
        // Local-only staff API; public bearer URLs support a separate browser context.
        const host = req.headers.host || "";
        if (req.headers.origin && new URL(req.headers.origin).host !== host)
          return reply(403, { error: "Cross-origin writes are not allowed." });
        const url = new URL(req.url!, `http://${host}`),
          route = url.pathname.slice(prefix.length);
        let body: any = {};
        if (req.method === "POST") {
          let input = "";
          for await (const chunk of req) {
            input += chunk;
            if (input.length > 8000000) throw new Error("Request too large.");
          }
          body = JSON.parse(input || "{}");
        }
        const data = await store();
        if (route === "publish" && req.method === "POST") {
          const { proposalId, versionId, number, expires } = body;
          if (
            typeof proposalId !== "string" ||
            typeof versionId !== "string" ||
            !Number.isInteger(number) ||
            !Number.isFinite(Date.parse(expires)) ||
            Date.parse(expires) <= Date.now()
          )
            throw new Error("Invalid or expired version.");
          const variantB = body.variant === "B";
          const variantO = variantB && body.version === "z";
          const variantQ = variantB && body.version === "ab";
          const variantP = variantB && (body.version === "aa" || variantQ);
          const document = publicDocument(body.document, variantB, variantO || variantP, variantP);
          if (variantO || variantP) {
            const tiers = document.tiers ?? [];
            const recommended = tiers.filter(({ recommended }) => recommended);
            if (recommended.length !== 1 || recommended[0].quote.total !== document.quotedPrice ||
              new Set(tiers.map(({ id }) => id)).size !== tiers.length || tiers.some((tier) =>
                !tier.id || tier.priceBreakdown.status !== "ready" ||
                !(tier.quote.total > 0) || tier.quote.total !== tier.priceBreakdown.total ||
                (variantP ? !verifiedSellingBreakdown(tier) : tier.priceBreakdown.fixed !== true)))
              throw new Error(variantP ? "Only fully reconciled customer prices can be shared." : "Only priced package options can be shared.");
          }
          const hash = createHash("sha256")
              .update(JSON.stringify(document))
              .digest("hex");
          const old = Object.values(data).find(
            (o) => o.versionId === versionId && o.proposalId === proposalId,
          );
          if (old) {
            if (old.hash !== hash)
              return reply(409, {
                error: "Published content is immutable. Create a revision.",
              });
            return reply(200, { token: old.token, published: old.published, variantB: old.variantB });
          }
          const token = randomBytes(32).toString("hex"),
            published = new Date().toISOString();
          for (const offer of Object.values(data))
            if (
              offer.proposalId === proposalId &&
              offer.response?.status !== "Accepted"
            )
              offer.supersededBy = versionId;
          data[token] = {
            token,
            proposalId,
            versionId,
            number,
            expires,
            document,
            published,
            ...(variantB && { variantB }),
            ...(variantO && { variantO }),
            ...(variantP && { variantP }),
            ...(variantQ && { variantQ }),
            hash,
          };
          await write(data);
          return reply(201, { token, published, variantB });
        }
        if (route === "responses" && req.method === "GET")
          return reply(
            200,
            Object.fromEntries(
              Object.values(data)
                .filter(
                  (o) =>
                    o.proposalId === url.searchParams.get("proposal") &&
                    o.response,
                )
                .map((o) => [o.versionId, o.response]),
            ),
          );
        const [token, action] = route.split("/");
        const offer = data[token];
        if (!offer)
          return reply(404, { error: "Customer link was not found." });
        if (req.method === "GET" && !action)
          return reply(200, {
            number: offer.number,
            expires: offer.expires,
            document: offer.document,
            response: offer.response,
            variantB: offer.variantB,
            revoked: !!offer.revoked,
            superseded: !!offer.supersededBy,
          });
        if (req.method === "POST" && action === "revoke") {
          offer.revoked ||= new Date().toISOString();
          await write(data);
          return reply(200, { ok: true });
        }
        if (req.method === "POST" && action === "response") {
          if (offer.response) {
            if (offer.response.status === body.status && (!offer.variantB || offer.response.tierId === body.tierId))
              return reply(200, offer.response);
            return reply(409, {
              error: "A response has already been recorded for this version.",
            });
          }
          if (
            offer.revoked ||
            offer.supersededBy ||
            Date.parse(offer.expires) <= Date.now()
          )
            return reply(409, {
              error:
                "This version is no longer available. Ask your travel planner for the latest version.",
            });
          if (offer.document.customerLayout && body.status !== "Accepted" && !(offer.variantP && body.status === "Changes requested"))
            return reply(400, { error: "Contact your travel planner for any itinerary changes." });
          if (offer.variantP && body.status === "Changes requested" && (typeof body.note !== "string" || !body.note.trim()))
            return reply(400, { error: "Describe the changes you’re requesting." });
          if (
            !["Accepted", "Declined", "Changes requested"].includes(
              body.status,
            ) ||
            typeof body.name !== "string" ||
            !body.name.trim() ||
            (body.status === "Accepted" && body.termsAgreed !== true)
          )
            throw new Error(
              "Enter your name and confirm the terms before accepting.",
            );
          const response: Response = {
            status: body.status,
            name: body.name.trim().slice(0, 200),
            note: String(body.note || "").slice(0, 10000),
            at: new Date().toISOString(),
          };
          if (offer.variantB && response.status === "Accepted") {
            if (offer.document.tiers?.length && typeof body.tierId !== "string")
              return reply(400, { error: "Choose an option before accepting." });
            const accepted = withVersionResponse({
              id: offer.versionId, number: offer.number, created: offer.published,
              expires: offer.expires, document: offer.document,
            }, { ...response, tierId: body.tierId });
            offer.document = accepted.document;
            offer.response = accepted.response;
          } else {
            offer.response = response;
          }
          await write(data);
          return reply(200, offer.response);
        }
        return reply(404, { error: "Unknown proposal action." });
      } catch (e) {
        reply(400, {
          error:
            e instanceof Error ? e.message : "Could not save proposal action.",
        });
      }
    };
    // Serialize reads and writes so duplicate accept/publish requests remain idempotent.
    queue = queue.then(run, run);
  };
}
export function proposalLApi(): Plugin {
  return {
    name: "proposal-l-local-api",
    configureServer(server) {
      server.middlewares.use(middleware(server.config.base));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(server.config.base));
    },
  };
}
