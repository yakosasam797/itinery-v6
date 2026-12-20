// V4 · J builder sections other than Days. Each edits one part of the customer page under the name customers
// read: the cover and route (Trip), "Where you'll stay", "Getting around", the activities in each day's plan,
// "Your trip price" with each family's share and "How you'll pay", and "What's included" / terms.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, Icon, IconButton, Menu, Money, StatusChip, TextArea, TextLink, type MenuItem } from "@paryatech/ui";
import { coverSlots, resolvedCover, type CoverDraft, type CoverField } from "../customer/cover-content";
import { copy, journeyCopy, paymentSplitCopy, readyCopy } from "../customer/customer-copy";
import { migratedDayMedia, publicMediaUrl } from "../customer/customer-data";
import { customerPreviewLayouts, type CustomerPreviewLayout } from "../customer-preview-layouts";
import { dateAt, type PlannerDay } from "../direction-model";
import { customerDocument, quoteFor, rateState } from "../l-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { routeFor } from "../proposal-route-model";
import { CoverEditor, type CoverChoice } from "../v4-cover-editor";
import { dayDateLabel, stayDetails, typeIcons } from "../v4-itinerary";
import { PreviewTemplatePicker } from "../v4-preview";
import { coverSuggestionsFor } from "../v4-preview-document";
import type { ProposalTier } from "../v4b/contracts";
import { describeParty, familiesOf, membersOf } from "../v4b/families-model";
import { isVariantK } from "../variant";
import { isSplit, partyFromProposal, partyWords, roomsLine, roomsOfFamily } from "../v4k/travellers-model";
import { paymentPlanFor } from "../v4b/payment-schedule";
import { PaymentScheduleEditor } from "../v4b/v4b-payment-schedule";
import { familyPrices } from "../v4e/family-prices";
import { isActivity, nightsLabel, nightsWithoutStay, partyLine, priceGap, routeStops, transportOn, type NightStay, type PlaceNights, type TransportLeg } from "./j-model";
import type { JOption } from "./option-state";

const format = createFormatters();
const civil = (start: string, offset: number) => dateAt(start, offset);

export interface SectionProps {
  p: OperationalProposal;
  view: OperationalProposal;
  disabled: boolean;
  multiple: boolean;
  optionName?: string;
  onPatch: (patch: Partial<OperationalProposal>, event: string) => void;
  onEdit: (day: PlannerDay, service: Service) => void;
  onRemove: (day: PlannerDay, service: Service) => void;
  onAdd: (type: string, dayId: string) => void;
  onAddHotel: (dayId: string) => void;
  serviceMenu: (service: Service) => MenuItem[];
  stayControls: (service: Service) => ReactNode;
  optionMarker: (service: Service) => ReactNode;
  onOpenDay: (dayId: string) => void;
  /** Points the customer view at the part being edited inside a section (e.g. "#payments"); null = the section. */
  onTarget: (selector: string | null) => void;
}

/** Focus or a click inside a sub-part points the customer view at the matching part of the page. */
const follow = (onTarget: SectionProps["onTarget"], selector: string | null) => ({
  onFocusCapture: () => onTarget(selector), onClickCapture: () => onTarget(selector),
});

function SectionHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <header className="jb-section-head">
    <div><h2>{title}</h2>{children && <p>{children}</p>}</div>
    {actions && <div className="jb-section-actions">{actions}</div>}
  </header>;
}

function dayOf(p: OperationalProposal, service: Service) {
  return p.days.find(({ services }) => services.some(({ id }) => id === service.id)) ?? p.days[0];
}

function ServiceRow({ props, service, media, title, meta, stay }: {
  props: SectionProps; service: Service; media: ReactNode; title?: string; meta: ReactNode; stay?: boolean;
}) {
  const { p, disabled } = props;
  const day = dayOf(p, service);
  return <li className="jb-item" data-service-id={service.id} tabIndex={-1} aria-label={title ?? service.title}>
    <span className="jb-item-media">{media}</span>
    <span className="jb-item-text">
      <strong>{title ?? service.title}</strong>
      <span>{meta}</span>
      {props.optionMarker(service)}
    </span>
    <span className="jb-item-actions">
      {stay && props.stayControls(service)}
      <Button size="sm" disabled={disabled} onClick={() => props.onEdit(day, service)}>Change</Button>
      <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`More for ${service.title}`} disabled={disabled} />} items={[
        ...props.serviceMenu(service),
        { id: "remove", label: "Remove", icon: "trash", destructive: true, disabled, onSelect: () => props.onRemove(day, service) },
      ]} />
    </span>
  </li>;
}

/** A night or move with nothing booked: one plain row (what is open · when) with its add action, not a card. */
function GapRow({ icon, title, meta, action, ...rest }: { icon: "bed" | "car"; title: ReactNode; meta?: string; action: ReactNode }
  & Record<`data-${string}`, string | boolean | undefined>) {
  return <li className="jb-gap-row" {...rest}>
    <Icon name={icon} size="sm" />
    <span className="jb-gap-text"><strong>{title}</strong>{meta && <span>{meta}</span>}</span>
    {action}
  </li>;
}

/* ───────────── Stays ───────────── */

export function StaysSection(props: SectionProps & { groups: PlaceNights[]; nights: NightStay[][]; focus?: string }) {
  const { p, view, groups, nights, disabled, focus } = props;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = focus ? list.current?.querySelector<HTMLElement>(`[data-group="${CSS.escape(focus)}"]`) : null;
    element?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [focus]);
  const total = nights.length;
  const open = nights.filter((stays) => !stays.length).length;
  return <div className="jb-section" ref={list}>
    <SectionHead title={journeyCopy.stays}>
      {[`${total} ${total === 1 ? "night" : "nights"}`, open ? `${open} without a stay` : "every night has a stay", props.optionName].filter(Boolean).join(" · ")}
    </SectionHead>
    {groups.length === 0 && <p className="jb-quiet">A one-day trip has no nights to stay.</p>}
    {groups.map((group) => {
      const checkIn = civil(p.start, group.from - 1);
      const checkOut = civil(p.start, group.to);
      const rows: ReactNode[] = [];
      const seen = new Set<string>();
      let gapFrom = 0;
      const closeGap = (to: number) => {
        if (!gapFrom) return;
        const from = gapFrom;
        gapFrom = 0;
        const dayId = p.days[from - 1].id;
        const gapIn = civil(p.start, from - 1);
        const gapOut = civil(p.start, to);
        // A gap over the whole place needs no dates: the place heading already says them.
        const whole = from === group.from && to === group.to;
        rows.push(<GapRow key={`gap-${from}`} icon="bed" title={whole ? "No stay yet" : `${nightsLabel(from, to)} · no stay yet`}
          meta={!whole && gapIn && gapOut ? format.dateRange(gapIn, gapOut) : undefined}
          action={<Button size="sm" variant="tertiary" leadingIcon="plus" disabled={disabled} onClick={() => props.onAddHotel(dayId)}>Add hotel</Button>} />);
      };
      for (let night = group.from; night <= group.to; night++) {
        const stays = nights[night - 1] ?? [];
        if (!stays.length) { if (!gapFrom) gapFrom = night; continue; }
        closeGap(night - 1);
        for (const { service, checkIn: start, nights: count } of stays) {
          if (seen.has(service.id)) continue;
          seen.add(service.id);
          const rooms = stayDetails(view, service).rooms;
          const range = nightsLabel(start + 1, start + count);
          const dates = format.dateRange(civil(p.start, start)!, civil(p.start, start + count)!);
          const photo = publicMediaUrl(service.image);
          rows.push(<ServiceRow key={service.id} props={props} service={service} stay
            media={photo ? <img src={photo} alt="" loading="lazy" /> : <Icon name="bed" size="md" />}
            meta={[range, dates, `${rooms} ${rooms === 1 ? "room" : "rooms"}`].join(" · ")} />);
        }
      }
      closeGap(group.to);
      return <section key={group.id} className="jb-place" data-group={group.id} data-focus={focus === group.id || undefined} aria-labelledby={`jb-place-${group.id}`}>
        <header className="jb-place-head">
          <h3 id={`jb-place-${group.id}`}>{group.place}</h3>
          <span>{nightsLabel(group.from, group.to)}{checkIn && checkOut ? ` · ${format.dateRange(checkIn, checkOut)}` : ""}</span>
        </header>
        <ul className="jb-items">{rows}</ul>
      </section>;
    })}
  </div>;
}

/* ───────────── Transport ───────────── */

export function TransportSection(props: SectionProps & { legs: TransportLeg[]; focus?: string }) {
  const { p, view, legs, disabled, focus } = props;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = focus ? list.current?.querySelector<HTMLElement>(`[data-leg="${CSS.escape(focus)}"]`) : null;
    element?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [focus]);
  const legDays = new Set(legs.map(({ dayIndex }) => dayIndex));
  const others = view.days.flatMap((day, index) => legDays.has(index) ? [] : transportOn(view, index).map((service) => ({ service, index })));
  const open = legs.filter(({ dayIndex }) => !transportOn(view, dayIndex).length).length;
  const row = (service: Service) => <ServiceRow key={service.id} props={props} service={service}
    media={<Icon name={typeIcons[service.type] ?? "car"} size="md" />}
    meta={[service.time, service.vendorName, service.optional && "Optional"].filter(Boolean).join(" · ") || service.type} />;
  return <div className="jb-section" ref={list}>
    <SectionHead title={journeyCopy.moves}>
      {[legs.length ? `${legs.length} ${legs.length === 1 ? "move" : "moves"}` : "No change of place", open ? `${open} without transport` : legs.length ? "all booked" : "",
        props.optionName].filter(Boolean).join(" · ")}
    </SectionHead>
    {/* Moves with nothing booked are one list of plain rows, not a card each. */}
    {open > 0 && <section className="jb-place" aria-labelledby="jb-open-moves">
      <header className="jb-place-head"><h3 id="jb-open-moves">{open} {open === 1 ? "move needs" : "moves need"} transport</h3>
        <span>The car, flight or train customers take</span></header>
      <ul className="jb-items jb-gaps">{legs.filter(({ dayIndex }) => !transportOn(view, dayIndex).length).map((leg) => {
        const date = civil(p.start, leg.dayIndex);
        return <GapRow key={leg.id} icon="car" data-leg={leg.id} data-focus={focus === leg.id || undefined}
          title={<>{leg.from} <span aria-hidden="true">→</span><span className="jb-sr"> to </span> {leg.to}</>}
          meta={`Day ${leg.dayIndex + 1}${date ? ` · ${dayDateLabel(date, ", ")}` : ""}`}
          action={<Button size="sm" variant="tertiary" leadingIcon="plus" disabled={disabled}
            aria-label={`Add transport from ${leg.from} to ${leg.to}`} onClick={() => props.onAdd("Transfer", p.days[leg.dayIndex].id)}>Add transport</Button>} />;
      })}</ul>
    </section>}
    {legs.filter(({ dayIndex }) => transportOn(view, dayIndex).length).map((leg) => {
      const date = civil(p.start, leg.dayIndex);
      const booked = transportOn(view, leg.dayIndex);
      return <section key={leg.id} className="jb-place" data-leg={leg.id} data-focus={focus === leg.id || undefined} aria-labelledby={`jb-leg-${leg.id}`}>
        <header className="jb-place-head">
          <h3 id={`jb-leg-${leg.id}`}>{leg.from} <span aria-hidden="true">→</span><span className="jb-sr"> to </span> {leg.to}</h3>
          <span>Day {leg.dayIndex + 1}{date ? ` · ${dayDateLabel(date, ", ")}` : ""}</span>
        </header>
        <ul className="jb-items">
          {booked.map(row)}
        </ul>
      </section>;
    })}
    {others.length > 0 && <section className="jb-place" aria-labelledby="jb-other-moves">
      <header className="jb-place-head"><h3 id="jb-other-moves">Other transfers</h3><span>Days without a change of place</span></header>
      <ul className="jb-items">{others.map(({ service }) => row(service))}</ul>
    </section>}
    {legs.length === 0 && others.length === 0 && <p className="jb-quiet">This trip stays in one place. Add a transfer from a day if it needs one.</p>}
  </div>;
}

/* ───────────── Activities ───────────── */

export function ActivitiesSection(props: SectionProps & { onFocusDay: (dayId: string) => void }) {
  const { p, view, disabled } = props;
  const count = view.days.reduce((sum, day) => sum + day.services.filter(isActivity).length, 0);
  return <div className="jb-section">
    <SectionHead title="Activities">
      {count ? `${count} ${count === 1 ? "activity" : "activities"} in the day plans · customers read them at the time you set` : "Sightseeing, tours and tickets, placed in each day's plan"}
    </SectionHead>
    {view.days.map((day, index) => {
      const activities = day.services.filter(isActivity);
      const stored = p.days[index];
      return <section key={day.id} className="jb-place" aria-labelledby={`jb-act-${day.id}`} onFocusCapture={() => props.onFocusDay(day.id)}
        onClickCapture={() => props.onFocusDay(day.id)}>
        <header className="jb-place-head">
          <h3 id={`jb-act-${day.id}`}>Day {index + 1} · {day.location || "Place not set"}</h3>
          <span>{[day.title || "Untitled day", !activities.length && "no activities"].filter(Boolean).join(" · ")}</span>
          <span className="jb-place-actions">
            <TextLink onClick={() => props.onOpenDay(stored.id)}>Edit day plan</TextLink>
            <Button size="sm" variant="ghost" leadingIcon="plus" disabled={disabled} onClick={() => props.onAdd("Experience", stored.id)}>Activity</Button>
          </span>
        </header>
        {activities.length > 0 && <ul className="jb-items">
          {activities.map((service) => <ServiceRow key={service.id} props={props} service={service}
            media={service.image ? <img src={publicMediaUrl(service.image)} alt="" loading="lazy" /> : <Icon name="compass" size="md" />}
            meta={<>{[service.time || "Time not set", service.vendorName].filter(Boolean).join(" · ")}
              {rateState(p, service) === "Unpriced" && <> · <span className="jb-warn">Rate needed</span></>}</>} />)}
        </ul>}
      </section>;
    })}
  </div>;
}

/* ───────────── Price & payments ───────────── */

export function PriceSection(props: SectionProps & { tier: ProposalTier; options: JOption[]; onSelectOption: (id: string) => void; onCosting: () => void }) {
  const { p, view, tier, options, disabled, onPatch, multiple } = props;
  const unpriced = view.days.flatMap(({ services }) => services).filter((s) => !s.optional && rateState(p, s) === "Unpriced").length;
  const prices = familyPrices(p, multiple ? tier.id : undefined);
  const travellers = partyLine(p, 0).split(" · ")[0];
  const priced = options.find(({ id }) => id === tier.id)?.total != null;
  const gap = priceGap(p, view, priced);
  // An option still being priced shows what is priced so far, and keeps the shares and payment plan folded away
  // until there is a total for them to mean anything.
  const soFar = priced ? 0 : quoteFor(p, multiple ? tier.id : undefined).total;
  const open = nightsWithoutStay(p, view).length;
  const openLine = open ? `${open} ${open === 1 ? "night" : "nights"} still need a stay` : gap?.hint;
  const [planOpen, setPlanOpen] = useState(false);
  const showPlan = priced || planOpen;
  return <div className="jb-section">
    <SectionHead title={copy.price}>Selling prices, as customers read them. Costs and margins stay in Costing.</SectionHead>
    <ul className="jb-prices" aria-label="Options and prices" {...follow(props.onTarget, null)}>
      {options.map((option) => {
        const current = option.id === tier.id;
        return <li key={option.id} className="jb-price" data-current={current || undefined}>
          <button type="button" className="jb-price-pick" aria-pressed={current} onClick={() => props.onSelectOption(option.id)}>
            <span className="jb-option-dot" aria-hidden="true" />
            <span className="jb-price-name"><strong>{option.name}</strong>
              {multiple && option.recommended && <StatusChip tone="success" size="sm" dot={false}>Our pick</StatusChip>}</span>
            <span className="jb-price-total">{option.total !== null ? <Money value={option.total} /> : <span className="jb-muted">Not priced</span>}</span>
            <span className="jb-price-for">{option.total !== null ? copy.priceFor(travellers, true)
              : current && soFar > 0 ? <><Money value={soFar} size="sm" /> so far{openLine ? ` · ${openLine}` : ""}</>
              : current && gap ? gap.hint : "Not priced yet"}</span>
          </button>
          {multiple && !option.recommended && <span className="jb-price-action"><Button size="sm" variant="tertiary" disabled={disabled}
            onClick={() => onPatch({ recommendedTierId: option.id }, `Made ${option.name} our pick`)}>Make our pick</Button></span>}
        </li>;
      })}
    </ul>
    {unpriced > 0 && <p className="jb-quiet"><TextLink onClick={props.onCosting}>Open costing</TextLink> to price {unpriced === 1 ? "the last service" : `the ${unpriced} services`} without a rate.</p>}

    {!showPlan && <p className="jb-quiet jb-plan-folded" {...follow(props.onTarget, "#payments")}>
      Each family's share and the payments are planned once this option is priced · <TextLink onClick={() => setPlanOpen(true)}>Edit schedule</TextLink>
    </p>}

    {showPlan && <section className="jb-subsection" aria-labelledby="jb-family-shares" {...follow(props.onTarget, "#trip-price")}>
      <header className="jb-place-head"><h3 id="jb-family-shares">Price for each family</h3><span>For information only</span></header>
      {prices && prices.families.length > 1 ? <>
        <ul className="jb-shares">{prices.families.map((family) => <li key={family.familyId}>
          <span><strong>{family.name}</strong><span>{describeParty(membersOf(p, family.familyId))}</span></span>
          <Money value={family.total} />
        </li>)}</ul>
        <p className="jb-quiet">{paymentSplitCopy.sharesNote}</p>
      </> : <p className="jb-quiet">{familiesOf(p).length > 1 ? "Each family's share shows once this option is priced." : "One family travels, so there are no shares to show."}</p>}
    </section>}

    {showPlan && <section className="jb-subsection" aria-labelledby="jb-payments" {...follow(props.onTarget, "#payments")}>
      <header className="jb-place-head"><h3 id="jb-payments">How you'll pay</h3><span>{multiple ? `${tier.name} · ` : ""}whole-trip instalments</span></header>
      <PaymentScheduleEditor key={tier.id} proposal={p} tier={tier} plan={paymentPlanFor(p, tier.id)} disabled={disabled} familyShares={false}
        onSave={(tiers, title) => onPatch({ tiers }, title)} />
    </section>}
  </div>;
}

/* ───────────── Inclusions & terms ───────────── */

export type TermsDraft = Pick<OperationalProposal, "inclusions" | "exclusions" | "terms">;

export function TermsSection(props: SectionProps & { onDraft: (draft: TermsDraft | null) => void }) {
  const { p, disabled, onPatch, onDraft } = props;
  const [draft, setDraft] = useState<TermsDraft>({ inclusions: p.inclusions ?? "", exclusions: p.exclusions ?? "", terms: p.terms ?? "" });
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(draft);
  const commit = useRef(() => {});
  commit.current = () => {
    clearTimeout(timer.current);
    if (saved) return;
    onPatch(latest.current, "Edited inclusions and terms");
    setSaved(true);
  };
  useEffect(() => () => { commit.current(); onDraft(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (patch: Partial<TermsDraft>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setDraft(next);
    setSaved(false);
    onDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => commit.current(), 900);
  };
  const fields: [keyof TermsDraft, string, string][] = [
    ["inclusions", copy.included, "Three nights with breakfast, private transfers and the sightseeing in the plan."],
    ["exclusions", copy.excluded, "Flights, visas, meals outside the plan, travel insurance and personal expenses."],
    ["terms", readyCopy.cancellation, "Deposit, balance due dates and the cancellation charges."],
  ];
  return <div className="jb-section">
    <SectionHead title={copy.included} actions={<span className="jb-save-state" role="status">{saved ? "Saved" : "Saving…"}</span>}>
      The three parts of "Before you book" on the customer page
    </SectionHead>
    <div className="jb-terms">
      {fields.map(([key, label, placeholder]) => <TextArea key={key} label={label} rows={key === "terms" ? 5 : 4} value={draft[key] ?? ""} disabled={disabled}
        placeholder={placeholder} hint={key === "terms" ? "Changing terms asks for a fresh rate review in Costing" : undefined}
        onValueChange={(value) => change({ [key]: value })} onBlur={() => commit.current()} />)}
    </div>
  </div>;
}

/* ───────────── Trip ───────────── */

export function TripSection(props: SectionProps & {
  layout: CustomerPreviewLayout; onLayout: (layout: CustomerPreviewLayout) => void; onCoverDraft: (cover: CoverDraft | undefined) => void;
  onEditTravellers: () => void; families: number; coverOnly?: boolean;
}) {
  const { p, disabled, onPatch, layout } = props;
  const document = useMemo(() => customerDocument(p, layout), [p, layout]);
  const suggested = useMemo(() => coverSuggestionsFor(document, p, layout), [document, p, layout]);
  const [draft, setDraft] = useState<CoverDraft>();
  const [saving, setSaving] = useState(false);
  const pending = useRef<CoverDraft | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = useRef(() => {});
  flush.current = () => {
    clearTimeout(timer.current);
    const next = pending.current;
    pending.current = undefined;
    setSaving(false);
    if (next?.title.trim()) onPatch({ coverEditor: next }, "Updated customer cover");
  };
  useEffect(() => () => { flush.current(); props.onCoverDraft(undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const value = resolvedCover(suggested, draft ?? p.coverEditor);
  const edit = (patch: Partial<CoverDraft>, field: CoverField) => {
    const next = { ...value, ...patch, edited: [...new Set([...value.edited, field])] };
    setDraft(next);
    setSaving(true);
    pending.current = next;
    props.onCoverDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flush.current(), 800);
  };
  const choices = useMemo(() => {
    const found = new Map<string, CoverChoice>();
    const add = (url: string | undefined, alt: string, day?: number) => {
      const src = publicMediaUrl(url);
      if (src && !found.has(src)) found.set(src, { src, alt, label: day ? `Day ${day} · ${alt}` : alt });
    };
    p.days.forEach((day, index) => {
      add(day.image, day.title, index + 1);
      for (const media of migratedDayMedia(day)) if (media.kind === "photo") add(media.src, media.caption || day.title, index + 1);
      for (const service of day.services) add(service.image, service.title, index + 1);
    });
    for (const photo of suggested.photos) add(photo.src, photo.alt);
    return [...found.values()];
  }, [p.days, suggested.photos]);
  const stops = routeStops(p);
  const route = routeFor(p);
  const families = familiesOf(p);
  // V4 · K: the party in K's words (one formatter for Trip, Overview and the customer view).
  const kParty = isVariantK() ? partyFromProposal(p) : undefined;
  const status = disabled ? "Read only" : !value.title.trim() ? "Add a title" : saving ? "Saving…" : "Saved";
  return <div className="jb-section">
    <SectionHead title="The cover" actions={<span className="jb-save-state" role="status">{status}</span>}>
      The first screen customers see: title, a short intro and {coverSlots[layout] === 1 ? "one photo" : `${coverSlots[layout]} photos`}
    </SectionHead>
    <div className="jb-cover" {...follow(props.onTarget, null)}>
      <div className="jb-template">
        <span>Template</span>
        <PreviewTemplatePicker value={layout} onChange={props.onLayout} templates={customerPreviewLayouts} compact disabled={props.coverOnly && disabled} />
      </div>
      <CoverEditor value={value} layout={layout} choices={choices} onEdit={edit} disabled={disabled} status={status}
        onReset={() => { setDraft(suggested); pending.current = suggested; setSaving(true); props.onCoverDraft(suggested); flush.current(); }} />
    </div>

    {!props.coverOnly && <><section className="jb-subsection" aria-labelledby="jb-route-title" {...follow(props.onTarget, ".cx-places")}>
      <header className="jb-place-head"><h3 id="jb-route-title">Route</h3>
        <span>{copy.route}: {route.startCity && route.endCity ? route.startCity === route.endCity ? `round trip from ${route.startCity}` : `${route.startCity} → ${route.endCity}` : "not set"}</span></header>
      {stops.length ? <ol className="jb-route-stops">
        {stops.map((stop) => <li key={stop.place + stop.dayIndex}>
          <button type="button" className="jb-stop-card" onClick={() => props.onOpenDay(p.days[stop.dayIndex].id)}>
            <strong>{stop.place}</strong>
            <span>{stop.nights ? `${stop.nights} ${stop.nights === 1 ? "night" : "nights"}` : "Last day"} · from Day {stop.dayIndex + 1}</span>
          </button>
        </li>)}
      </ol> : <p className="jb-quiet">Add a place to each day in Days to plan the route.</p>}
      <p className="jb-quiet">The route follows each day's place. Change places in Days.</p>
    </section>

    <section className="jb-subsection" aria-labelledby="jb-travellers-title" {...follow(props.onTarget, ".cx-facts")}>
      <header className="jb-place-head"><h3 id="jb-travellers-title">{copy.travellers}</h3><span>{kParty ? partyWords(kParty) : partyLine(p, props.families)}</span>
        <span className="jb-place-actions"><Button size="sm" variant="secondary" leadingIcon="users" disabled={disabled} onClick={props.onEditTravellers}>Edit travellers and rooms</Button></span>
      </header>
      {kParty ? isSplit(kParty) ? <ul className="jb-shares">{kParty.families.map((family) => <li key={family.id}>
        <span><strong>{family.name}</strong><span>{roomsLine(roomsOfFamily(kParty, family.id)) || "No travellers yet"}</span></span>
      </li>)}</ul> : <p className="jb-quiet">{roomsLine(kParty.rooms)}{p.client ? ` · ${copy.preparedFor.toLowerCase()} ${p.client}` : ""}</p>
      : families.length ? <ul className="jb-shares">{families.map((family) => <li key={family.id}>
        <span><strong>{family.name}</strong><span>{describeParty(membersOf(p, family.id)) || "No travellers yet"}</span></span>
      </li>)}</ul> : <p className="jb-quiet">{p.travelers} {p.travelers === 1 ? "traveller" : "travellers"}{p.client ? ` · ${copy.preparedFor.toLowerCase()} ${p.client}` : ""}</p>}
    </section></>}
  </div>;
}
