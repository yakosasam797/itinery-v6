/**
 * V4 · G rate card (Vendors → a hotel → Rate card): the supplier sheet, faithfully, in the DS. Header facts, then
 * "Test this rate card" (price a party on this card with the real resolver), the seasons with every date window plus
 * unpriced dates, each room type with its occupancy basis and a meal plan × season grid (supplement columns carry
 * their age bands; N/A stays N/A; values to check carry a dot), compact supplement chips and one "to check" line per
 * room. Below: supplier notes and inclusions beside the terms and special supplements; source and tax last.
 * Read-only: numbers are transcribed exactly.
 */
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, DataTable, DateText, DescriptionList, EmptyState, EntityCell, Icon, IconButton, IconText, IdChip, ItemList, Money,
  MoneyCell, Panel, Popover, RecordHeader, ServiceTypeLabel, RecordOverviewLayout, RecordPageTemplate, SeasonLegend, StatusChip,
  TabBar, rateCellKey, type IconName, type MinorRateMatrixValues, type MinorRateValue, type RateMatrixGroup, type RateSeason,
  type StatusTone,
} from "@paryatech/ui";
import {
  basisLabels, mealPlanNames, type AgeBand, type MealPlanCode, type OccupantSupplement, type RateCardG, type RoomTypeG,
  type SeasonG, type SpecialSupplement, type SupplierNote, type TaxHandling,
} from "../proposal/v4g";
import type { VendorDetails } from "./model";
import type { Navigate, VendorTab } from "./routes";
import { gCardsOf } from "./g-hotels";
import { FlaggedRateMatrix } from "./FlaggedRateMatrix.gap";
import { RateCardGTest } from "./RateCardGTest";
import "./rate-card-g.css";

const format = createFormatters();
const toneOf: Record<SeasonG["kind"], RateSeason["tone"]> = { season: "high", low: "low", normal: "shoulder", peak: "peak", special: "peak" };
const minor = (amount: number) => BigInt(Math.round(amount * 100));

export function taxText(tax: TaxHandling): string {
  switch (tax.mode) {
    case "not-stated": return "Not stated on the sheet";
    case "net": return "Net rates";
    case "gst-extra": return `GST extra${tax.ratePercent !== undefined ? ` (${tax.ratePercent}%)` : ""}`;
    case "gst-inclusive": return `GST included${tax.ratePercent !== undefined ? ` (${tax.ratePercent}%)` : ""}${tax.confirmed ? "" : " · to confirm"}`;
    case "rack-plus-gst": return `Rack + GST${tax.ratePercent !== undefined ? ` (${tax.ratePercent}%)` : ""}`;
    case "commissionable": return `Commissionable${tax.commissionPercent !== undefined ? ` (${tax.commissionPercent}% commission)` : ""}`;
  }
}

function supplementAmount(s: OccupantSupplement, roomTypeId: string, meal: MealPlanCode, seasonId: string) {
  return s.amounts.find((a) => (!a.roomTypeIds || a.roomTypeIds.includes(roomTypeId))
    && (!a.mealPlans || a.mealPlans.includes(meal)) && (!a.seasonIds || a.seasonIds.includes(seasonId)))?.amount;
}

function appliesTo(s: OccupantSupplement, roomTypeId: string) {
  return s.amounts.some((a) => !a.roomTypeIds || a.roomTypeIds.includes(roomTypeId));
}

const shortLabel: Record<OccupantSupplement["kind"], string> = {
  "extra-adult": "Extra adult", "extra-child": "Extra child", "extra-bed": "Extra bed", "extra-mattress": "Extra mattress",
  "extra-pax": "Extra bed/pax", cnb: "CNB", "complimentary-child": "Free child",
};

/** "6–11", "12+", "<6", "above 6–12": the band as short as the sheet's meaning allows. */
export function bandText(band?: AgeBand): string {
  if (!band) return "";
  const { minAge: min, maxAge: max } = band;
  const above = band.minInclusive === false;
  if (min !== undefined && max !== undefined) return `${above ? "above " : ""}${min}–${max}`;
  if (min !== undefined) return above ? `above ${min}` : `${min}+`;
  if (max !== undefined) return band.maxInclusive === false ? `<${max}` : `≤${max}`;
  return "";
}

/** "Extra child 6–11", "Extra adult 12+", "1 child <6 free". Amounts live in the grid. */
export function chipLabel(s: OccupantSupplement): string {
  const band = bandText(s.ageBand);
  if (s.kind === "complimentary-child")
    return `${s.maxCount === undefined ? "Children" : `${s.maxCount} ${s.maxCount === 1 ? "child" : "children"}`}${band ? ` ${band}` : ""} free`;
  return [shortLabel[s.kind], band].filter(Boolean).join(" ");
}

const bedText: Record<OccupantSupplement["bed"], string> = {
  "extra-bed": "Extra bed", "extra-mattress": "Extra mattress", "no-bed": "No bed", unspecified: "Not stated",
};

function SupplementChips({ supplements }: { supplements: OccupantSupplement[] }) {
  if (!supplements.length) return null;
  return <div className="g-supplements" role="group" aria-label="Supplements">
    <span className="g-card-muted">Supplements</span>
    {supplements.map((s) => <Popover key={s.id} width="sm" title={chipLabel(s)} align="start"
      trigger={<Button size="xs" variant="secondary" trailingIcon="info">{chipLabel(s)}</Button>}>
      <div className="g-supplement-pop">
        <p className="g-supplement-quote">“{s.label}”</p>
        <DescriptionList columns={1} items={[
          { label: "Charged", value: s.kind === "complimentary-child" ? "Free" : "Per person per night · amounts in the grid" },
          { label: "Bed", value: bedText[s.bed] },
          ...(s.maxCount !== undefined ? [{ label: "Limit", value: `${s.maxCount} ${s.maxCountScope === "room" ? "per room" : s.maxCountScope === "booking" ? "per booking" : "(per room or booking not stated)"}` }] : []),
        ]} />
        {s.note && <p className="g-supplement-note"><Icon name="alert-triangle" size="sm" /> {s.note}</p>}
      </div>
    </Popover>)}
  </div>;
}

const noteKind: Record<SupplierNote["kind"], string> = {
  typo: "Possible typo", ambiguity: "Unclear", "manual-confirmation": "Confirm with hotel", stale: "Out of date", info: "Note",
};
const noteTone: Record<SupplierNote["kind"], StatusTone> = {
  typo: "warning", stale: "warning", ambiguity: "info", "manual-confirmation": "info", info: "neutral",
};

/** One line per note: severity icon, the text (full on expand) and one chip that says what kind of check it is. */
function NoteRow({ text, chip, tone, icon }: { text: string; chip?: string; tone: StatusTone; icon: IconName }) {
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);
  const id = useId();
  // The toggle appears only when the one-line text is actually cut off at this width.
  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element || open) return;
    const measure = () => setCut(element.scrollWidth > element.clientWidth + 1);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [open, text]);
  const long = open || cut;
  return <li className="g-note-row" data-tone={tone}>
    <Icon name={icon} size="sm" />
    <span ref={textRef} id={id} className="g-note-text" data-open={open || undefined} title={cut && !open ? text : undefined}>{text}</span>
    <span className="g-note-end">
      {chip && <StatusChip size="sm" dot={false} tone={tone}>{chip}</StatusChip>}
      {long && <IconButton size="xs" variant="ghost" icon={open ? "chevron-up" : "chevron-down"} label={open ? "Show less" : "Show the full note"}
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} />}
    </span>
  </li>;
}

function NoteRows({ notes }: { notes: SupplierNote[] }) {
  return <ul className="g-note-rows">
    {notes.map((note) => <NoteRow key={note.id} text={note.text}
      // One chip: the kind says it already; a plain note that needs the hotel says that instead.
      chip={note.kind === "info" && note.needsConfirmation ? "Needs confirmation" : noteKind[note.kind]}
      tone={note.needsConfirmation ? noteTone[note.kind] === "neutral" ? "warning" : noteTone[note.kind] : "neutral"}
      icon={note.needsConfirmation ? "alert-triangle" : "info"} />)}
  </ul>;
}

/** "⚠ 3 values to check": the flagged cells and room notes, folded into one line under the grid. */
function RoomChecks({ flags, notes }: { flags: string[]; notes: SupplierNote[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const count = flags.length + notes.length;
  if (!count) return null;
  const label = notes.length ? `${count} to check` : `${count} ${count === 1 ? "value" : "values"} to check`;
  return <div className="g-room-checks">
    <Button size="xs" variant="ghost" leadingIcon="alert-triangle" trailingIcon={open ? "chevron-up" : "chevron-down"}
      aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{label}</Button>
    {open && <ul id={id} className="g-note-rows">
      {flags.map((flag) => <NoteRow key={flag} text={flag} tone="warning" icon="alert-triangle" />)}
      {notes.map((note) => <NoteRow key={note.id} text={note.text} chip={noteKind[note.kind]} tone={noteTone[note.kind]}
        icon={note.needsConfirmation ? "alert-triangle" : "info"} />)}
    </ul>}
  </div>;
}

function RoomTypePanel({ card, room }: { card: RateCardG; room: RoomTypeG }) {
  const meals = card.mealPlans.filter((meal) => room.rates[meal]);
  const supplements = card.supplements.filter((s) => appliesTo(s, room.id));
  const chips = card.supplements.filter((s) => appliesTo(s, room.id) || s.kind === "complimentary-child");
  const baseLabel = basisLabels[room.basis].toUpperCase();
  // Seasons are listed with their windows above; the grid names them only, so the columns stay readable.
  const groups: RateMatrixGroup[] = card.seasons.map((season) => ({
    id: season.id, name: season.name, tone: toneOf[season.kind],
    columns: [
      { id: "base", label: baseLabel, description: "Per room" },
      ...supplements.map((s) => ({ id: s.id, label: shortLabel[s.kind], description: s.ageBand ? s.ageBand.asWritten : s.appliesTo === "children" ? "Children" : "Per person" })),
    ],
  }));
  const values: Record<string, MinorRateValue> = {};
  const cellFlags: Record<string, string> = {};
  const flags: string[] = [];
  for (const meal of meals) for (const season of card.seasons) {
    const cell = room.rates[meal]?.[season.id];
    values[rateCellKey(meal, season.id, "base")] = cell ? { state: "price", amountMinor: minor(cell.amount) } : { state: "blank" };
    if (cell?.flag) {
      cellFlags[rateCellKey(meal, season.id, "base")] = cell.flag;
      flags.push(`${season.name} · ${meal}: ${cell.flag}`);
    }
    for (const s of supplements) {
      const amount = supplementAmount(s, room.id, meal, season.id);
      values[rateCellKey(meal, season.id, s.id)] = amount === undefined ? { state: "blank" } : amount === "n/a" ? { state: "na" } : { state: "price", amountMinor: minor(amount) };
    }
  }
  const scoped = [...(room.notes ?? []), ...card.notes.filter((note) => note.scope?.roomTypeId === room.id)];
  const p = room.policy;
  const known = (value: string | boolean, yes = "Allowed", no = "Not allowed") => value === "unknown" ? "Not stated" : value === true || value === "allowed" ? yes : no;
  return <Panel title={room.name} meta={[basisLabels[room.basis], room.inventoryNote].filter(Boolean).join(" · ")}>
    <div className="g-room-type">
      <DescriptionList columns={3} items={[
        { label: "Base rate covers", value: `${p.includedOccupancy} ${p.includedOccupancy === 1 ? "guest" : "guests"} (${basisLabels[room.basis]})` },
        { label: "Maximum", value: p.maxTotal !== undefined ? `${p.maxTotal} guests` : p.maxAdults !== undefined ? `${p.maxAdults} adults` : "Not stated" },
        { label: "Minimum adults", value: p.minAdults !== undefined ? String(p.minAdults) : "Not stated" },
        { label: "Minors alone", value: known(p.minorsAlone) },
        { label: "Extra bed", value: p.extraBedAllowed === "unknown" ? "Not stated" : p.extraBedAllowed ? "Allowed" : "N/A" },
        { label: "Bed layout", value: room.bedConfiguration === "unspecified" ? "Not stated" : room.bedConfiguration.replace("-", " ") },
      ]} />
      {meals.length ? <FlaggedRateMatrix aria-label={`${room.name} rates`} flags={cellFlags}
        rows={meals.map((meal) => ({ id: meal, label: meal, description: mealPlanNames[meal].replace(/ \(.*\)$/, "") }))}
        groups={groups} values={values as MinorRateMatrixValues} currency={card.currency} rowHeaderLabel="Meal plan"
        unit={`Per night · ${card.priceColumns.priced.asWritten}`} trimWholeAmounts />
        : <EmptyState size="sm" icon="receipt" title="No rates printed for this room" />}
      {(chips.length > 0 || flags.length + scoped.length > 0) && <div className="g-room-foot-row">
        <SupplementChips supplements={chips} />
        <RoomChecks flags={flags} notes={scoped} />
      </div>}
    </div>
  </Panel>;
}

/** An icon for each inclusion, by what it mentions. The sheet's wording stays as printed. */
function inclusionIcon(text: string): IconName {
  if (/pool/i.test(text)) return "sun";
  if (/wi-?fi/i.test(text)) return "globe";
  if (/bonfire|camp ?fire/i.test(text)) return "sparkles";
  if (/drink|meal|restaurant|breakfast|cuisine|dinner|lunch/i.test(text)) return "utensils";
  if (/child|play|games/i.test(text)) return "users";
  if (/occupancy|per room/i.test(text)) return "bed";
  if (/inventory|rooms/i.test(text)) return "hotel";
  return "check-circle";
}

const isCheckInLine = (text: string) => /check[\s-]*in/i.test(text) && /check[\s-]*out/i.test(text);

function SpecialsTable({ specials }: { specials: SpecialSupplement[] }) {
  const per = (s: SpecialSupplement, who: "adult" | "child" | "room") => s.charges.find((c) => c.per === who)?.amount;
  const has = (who: "adult" | "child" | "room") => specials.some((s) => per(s, who) !== undefined);
  const amount = (who: "adult" | "child" | "room") => (s: SpecialSupplement) => {
    const value = per(s, who);
    return value === undefined ? <span className="g-card-muted">—</span> : <MoneyCell amount={value} />;
  };
  return <DataTable label="Special and peak supplements" rows={specials} getRowId={(s) => s.id} layout="fit" density="compact"
    bleed={false} mobileLayout="scroll" loading={false}
    empty={<EmptyState size="sm" title="None on the sheet" />}
    columns={[
      { id: "event", header: "Event", width: "minmax(9rem, 2fr)", mobile: "title", cell: (s) => <span className="g-special">
        <span>{s.name}</span>
        <small>{s.dates === "not-stated" ? "Dates not stated" : s.dates.map((d) => d.from === d.to ? format.date(d.from) : format.dateRange(d.from, d.to)).join(", ")}</small>
      </span> },
      ...(has("adult") ? [{ id: "adult", header: "Per adult", align: "end" as const, cell: amount("adult") }] : []),
      ...(has("child") ? [{ id: "child", header: "Per child", align: "end" as const, cell: amount("child") }] : []),
      ...(has("room") ? [{ id: "room", header: "Per room", align: "end" as const, cell: amount("room") }] : []),
    ]} />;
}

function TermsPanel({ card, missing }: { card: RateCardG; missing: string[] }) {
  const sections = [
    ...(card.paymentTerms.length ? [{ title: "Payment", items: card.paymentTerms }] : []),
    ...(card.cancellationPolicy.length ? [{ title: "Cancellation", items: card.cancellationPolicy }] : []),
  ];
  const times = card.checkIn || card.checkOut;
  return <Panel title="Terms">
    <div className="g-terms">
      {times && <dl className="g-terms-times">
        <div><dt>Check-in</dt><dd>{card.checkIn ?? "Not stated"}</dd></div>
        <div><dt>Check-out</dt><dd>{card.checkOut ?? "Not stated"}</dd></div>
      </dl>}
      {sections.map((section) => <section key={section.title} className="g-terms-section">
        <h3>{section.title}</h3>
        <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>)}
      {missing.length > 0 && <p className="g-card-muted">Not on the sheet: {missing.join(", ")}.</p>}
    </div>
  </Panel>;
}

export function RateCardGPage({ card }: { card: RateCardG }) {
  const seasons: RateSeason[] = card.seasons.map((season) => ({
    id: season.id, name: season.name, tone: toneOf[season.kind], ranges: season.windows,
    note: season.asWritten,
  }));
  const confirm = [...card.notes.filter((n) => n.needsConfirmation && !n.scope?.roomTypeId), ...card.roomTypes.flatMap((r) => (r.notes ?? []).filter((n) => n.needsConfirmation))];
  const cardNotes = card.notes.filter((note) => !note.scope?.roomTypeId);
  const inclusions = card.inclusions.filter((text) => !(card.checkIn && isCheckInLine(text)));
  const missing = [
    !(card.checkIn || card.checkOut) && "check-in and check-out times",
    !card.paymentTerms.length && "payment terms",
    !card.cancellationPolicy.length && "cancellation",
    !card.inclusions.length && "inclusions",
    !card.specialSupplements.length && "special supplements",
  ].filter((x): x is string => Boolean(x));
  return <RecordPageTemplate
    header={<RecordHeader title={card.hotel.name} media={{ icon: "receipt" }}
      tags={<StatusChip size="sm" tone={card.source.confirmed ? "success" : "warning"}>{card.source.confirmed ? "Source confirmed" : "Source not confirmed"}</StatusChip>}
      meta={[
        <IconText key="city" icon="map-pin">{card.hotel.city}, {card.hotel.region}</IconText>,
        <span key="valid">Valid <DateText value={card.validity.from} /> – <DateText value={card.validity.to} /></span>,
        <IdChip key="code" value={card.vendor.code} label="Vendor code" />,
        card.currency,
      ]} />}
    banner={confirm.length ? <div className="g-card-banner" role="note">
      <StatusChip tone="warning">{confirm.length} to confirm with the hotel</StatusChip>
      <span>The finder flags these whenever a stay depends on them. Numbers stay exactly as printed.</span>
    </div> : undefined}
    contentLabel="Rate card">
    <div className="g-card-body">
      <RateCardGTest card={card} />
      <Panel title="Seasons" meta={`${card.seasons.length} ${card.seasons.length === 1 ? "season" : "seasons"}`}>
        <SeasonLegend seasons={seasons} aria-label="Seasons" />
        {/* In the body, not the Panel footer: the footer's flex row squeezed the long reasons to one letter wide. */}
        {card.unpriced.length > 0 && <div className="g-card-unpriced">
          <ItemList items={card.unpriced.map((span, i) => ({ id: String(i), icon: span.kind === "blackout" ? "ban" : "calendar",
            label: span.kind === "blackout" ? "Blackout" : "No rate printed", meta: span.reason,
            value: <><DateText value={span.from} /> – <DateText value={span.to} /></> }))} />
        </div>}
      </Panel>
      {card.roomTypes.map((room) => <RoomTypePanel key={room.id} card={card} room={room} />)}
      <div className="g-card-bottom">
        <div className="g-card-col">
          <Panel title="Supplier notes" meta={`${cardNotes.length + card.manualConfirmation.length}`}>
            {cardNotes.length ? <NoteRows notes={cardNotes} /> : <p className="g-card-muted">No notes.</p>}
            {card.manualConfirmation.length > 0 && <div className="g-card-manual">
              <h3>Always confirm with the hotel</h3>
              <ul className="g-note-rows">{card.manualConfirmation.map((text) => <NoteRow key={text} text={text} tone="info" icon="phone" />)}</ul>
            </div>}
          </Panel>
          {inclusions.length > 0 && <Panel title="Inclusions" meta={`${inclusions.length}`}>
            <ul className="g-inclusions">{inclusions.map((text) => <li key={text}><Icon name={inclusionIcon(text)} size="sm" /><span>{text}</span></li>)}</ul>
          </Panel>}
          {card.extras.length > 0 && <Panel title="Extras" meta="À la carte · not in room rates">
            <ul className="g-extras">{card.extras.map((x) => <li key={x.name}>
              <span><span>{x.name}</span>{/per [^.]*/i.test(x.asWritten) && <small>{x.asWritten.match(/per [^.]*/i)![0]}</small>}</span>
              <Money value={x.amount} />
            </li>)}</ul>
          </Panel>}
        </div>
        <div className="g-card-col">
          <TermsPanel card={card} missing={missing} />
          {card.specialSupplements.length > 0 && <Panel title="Special and peak supplements" padding="none">
            <SpecialsTable specials={card.specialSupplements} />
          </Panel>}
        </div>
      </div>
      <Panel title="Source and tax">
        <DescriptionList columns={3} items={[
          { label: "Source document", value: <span className="g-card-source">{card.source.file}<small>{card.source.title}</small></span> },
          { label: "Currency", value: card.currency },
          { label: "Priced column", value: card.priceColumns.priced.asWritten },
          { label: "Tax basis", value: <>{taxText(card.priceColumns.priced.tax)}{card.priceColumns.priced.tax.note && <small className="g-card-small">{card.priceColumns.priced.tax.note}</small>}</> },
          ...(card.priceColumns.rack ? [{ label: "Rack column", value: `${card.priceColumns.rack.asWritten} · ${taxText(card.priceColumns.rack.tax)}` }] : []),
          ...(card.priceColumns.nonCommissionable ? [{ label: "Non-commissionable", value: card.priceColumns.nonCommissionable.asWritten }] : []),
          { label: "Validity", value: <><DateText value={card.validity.from} /> – <DateText value={card.validity.to} /><small className="g-card-small">As printed: {card.validity.asWritten}</small></> },
          ...(card.adultFromAge !== undefined ? [{ label: "Priced as adult from", value: `${card.adultFromAge} years` }] : []),
        ]} />
      </Panel>
    </div>
  </RecordPageTemplate>;
}

/** The hotel's vendor record on G: overview and its rate cards in the G template. */
export function GHotelRecord({ vendor, tab, navigate }: { vendor: VendorDetails; tab: VendorTab; navigate: Navigate }) {
  const cards = gCardsOf(vendor.id);
  const card = cards[0];
  const open = (target: RateCardG) => navigate({ view: "rate-card", id: target.id, tab: "prices", from: "vendor" });
  const current = tab === "suppliers" ? "overview" : tab;
  return <RecordPageTemplate
    header={<RecordHeader title={vendor.name} media={{ name: vendor.name }}
      meta={[
        <ServiceTypeLabel key="type" type="accommodation" size="sm" />,
        <IconText key="city" icon="map-pin">{[vendor.city, vendor.state].filter(Boolean).join(", ")}</IconText>,
        <IdChip key="code" value={vendor.code} label="Vendor code" />,
        vendor.contactName && <IconText key="contact" icon="building">{vendor.contactName}</IconText>,
      ]}
      actions={card ? <Button variant="tertiary" leadingIcon="receipt" onClick={() => open(card)}>Open rate card</Button> : undefined} />}
    tabs={<TabBar aria-label="Vendor sections" value={current}
      onValueChange={(value) => navigate({ view: "vendor", id: vendor.id, tab: value as VendorTab })}
      items={[{ value: "overview", label: "Overview" }, { value: "rate-cards", label: "Rate cards", count: cards.length }]} />}>
    {current === "overview" ? <RecordOverviewLayout
      main={<Panel title="Hotel">
        <DescriptionList items={[
          { label: "Hotel", value: vendor.name },
          { label: "City", value: [vendor.city, vendor.state].filter(Boolean).join(", ") },
          { label: "Supplier", value: vendor.contactName },
          { label: "Room types", value: card ? String(card.roomTypes.length) : "—" },
          { label: "Meal plans", value: card?.mealPlans.join(", ") ?? "—" },
          { label: "Rate card valid", value: card ? <><DateText value={card.validity.from} /> – <DateText value={card.validity.to} /></> : "—" },
        ]} />
      </Panel>}
      rail={<Panel title="Contact">
        <DescriptionList columns={1} items={[
          { label: "Phone", value: vendor.phone },
          { label: "Email", value: vendor.email },
          { label: "Address", value: card?.vendor.address ?? "" },
        ]} />
      </Panel>} />
      : <DataTable label="Rate cards" rows={cards} getRowId={(c) => c.id} onRowClick={open} layout="fit" loading={false}
        empty={<EmptyState title="No rate cards yet" description="This hotel has no rate card in the G template." />}
        columns={[
          { id: "card", header: "Rate card", width: "minmax(260px, 2fr)", cell: (c) => <EntityCell title={c.source.title} code={c.source.file} media={{ icon: "receipt" }} /> },
          { id: "valid", header: "Validity", cell: (c) => <span><DateText value={c.validity.from} /> – <DateText value={c.validity.to} /></span> },
          { id: "rooms", header: "Room types", align: "end", cell: (c) => <span className="g-num">{c.roomTypes.length}</span> },
          { id: "confirm", header: "To confirm", cell: (c) => {
            const n = c.notes.filter((note) => note.needsConfirmation).length;
            return n ? <StatusChip size="sm" tone="warning">{n} notes</StatusChip> : <StatusChip size="sm" tone="success">None</StatusChip>;
          } },
        ]} />}
  </RecordPageTemplate>;
}
