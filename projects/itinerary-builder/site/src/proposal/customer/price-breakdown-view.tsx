import { Icon } from "@paryatech/ui";
import type { CSSProperties, ReactNode } from "react";
import { WhatsAppLink } from "./whatsapp";
import { copy, familyCopy } from "./customer-copy";
import { PrintSignoff } from "./customer-print-content";
import { money, type CustomerItinerary } from "./customer-itinerary";
import { groupShares, type BreakdownShare, type BreakdownTraveller, type PriceBreakdown as Breakdown } from "./price-breakdown";
import type { FamilyPriceDetails, FamilyShare } from "../v4b/contracts";
import { isVariantE } from "../variant";

type Group = ReturnType<typeof groupShares>[number];
const words = copy.breakdown;
const bed = { "extra-bed": "extra bed", "no-bed": "sharing your bed", "existing-bed": "existing bed", cot: "cot" };
// V4 · E labels travellers "Adult 1", "Child · 9", "Infant · 1" (no names), so the label already says who they are.
const eLabel = (person: BreakdownTraveller) => isVariantE() && /^(Adult( \d+)?|(Child|Infant) · \d+)( \(\d+\))?$/.test(person.name);
const description = (person: BreakdownTraveller) => [
  !eLabel(person) && person.kind[0].toUpperCase() + person.kind.slice(1) + (person.age !== undefined ? ", age " + person.age : ""),
  person.bed && bed[person.bed], person.roomNote,
].filter(Boolean).join(" · ");
const heading = ({ people }: Group) => people.length === 1 ? people[0].name : "Each " + people[0].kind + " (" + people.length + ")";

function Amount({ value, compact = false }: { value: number; compact?: boolean }) {
  return <data value={value}>{compact ? money(value).replace("\u20b9", "").trim() : money(value)}</data>;
}
function Line({ children, value, className, included }: { children: ReactNode; value: number; className?: string; included?: boolean }) {
  return <div className={"cx-breakdown-line " + (className ?? "")}>
    <span>{children}</span>{included && !value ? <span>{words.included}</span> : <Amount value={value} />}
  </div>;
}

function PersonShares({ breakdown }: { breakdown: Breakdown }) {
  const { travellers, shares, parts, taxTotal, taxes, total } = breakdown;
  const groups = groupShares(breakdown);
  const gst = "GST" + (taxes.length === 1 ? " (" + taxes[0].ratePercent + "%)" : "");
  const rows = [
    ...parts.map(({ part, label, total }) => ({ label, total, get: (share: BreakdownShare) => share.parts[part] ?? 0 })),
    ...(taxes.length ? [{ label: gst, total: taxTotal, get: (share: BreakdownShare) => share.tax }] : []),
  ];
  const single = travellers.length === 1;
  const table = !single && travellers.length <= 6 && groups.length > 0;
  return <section className="cx-breakdown-people">
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h3>{single ? words.you : words.people}</h3>
    {single && <div className="cx-breakdown-single">{rows.map(({ label, total: amount }) => <Line key={label} value={amount}>{label}</Line>)}
      <Line value={total} className="cx-breakdown-total">Your total</Line></div>}
    {table && (
      // paryatech-ignore-next-line no-native-control -- This customer pricing table needs native column and row scopes and repeats in print.
      <table className="cx-breakdown-table" style={{ "--cx-share-columns": groups.length + 2 } as CSSProperties}>
      <thead><tr><th scope="col">₹ per person</th>
        {groups.map((group) => <th scope="col" key={group.share.travellerId}>{heading(group)}
          {group.people.length === 1 && <small>{description(group.people[0])}</small>}</th>)}
        <th scope="col">Total</th></tr></thead>
      <tbody>{rows.map(({ label, total: amount, get }) => <tr key={label}><th scope="row">{label}</th>
        {groups.map(({ share }) => <td key={share.travellerId}><Amount value={get(share)} compact /></td>)}
        <td><Amount value={amount} compact /></td></tr>)}</tbody>
      <tfoot><tr><th scope="row">Their total</th>
        {groups.map(({ share, people }) => <td key={share.travellerId}><Amount value={share.total} />
          {people.length > 1 && <small> × {people.length}</small>}</td>)}
        <td><Amount value={total} /></td></tr></tfoot>
    </table>)}
    {!single && <div className="cx-breakdown-cards" data-table={table || undefined}>
      {groups.map((group, index) => {
        const { share, people } = group;
        const id = "cx-share-" + index;
        return <section className="cx-breakdown-person" key={share.travellerId} aria-labelledby={id}>
          <div className="cx-breakdown-line"><strong id={id}>{heading(group)}</strong><Amount value={share.total} /></div>
          {people.length === 1 && <p>{description(people[0])}</p>}
          {rows.filter(({ get }) => get(share) > 0).map(({ label, get }) => <Line key={label} value={get(share)}>{label}</Line>)}
        </section>;
      })}
    </div>}
    {travellers.map((person, i) => person.kind === "infant" && !shares[i].total
      ? <p className="cx-breakdown-note" key={person.id}>{eLabel(person) ? "The infant" : `${person.name} (infant)`} travels free on this trip.</p> : null)}
  </section>;
}

function FamilyShares({ breakdown, families, familyShares }: {
  breakdown: Breakdown; families: NonNullable<FamilyPriceDetails["families"]>; familyShares: FamilyShare[];
}) {
  const { travellers, shares, parts, taxes, taxTotal, total } = breakdown;
  const gst = `GST${taxes.length === 1 ? ` (${taxes[0].ratePercent}%)` : ""}`;
  const rows = [
    ...parts.map(({ part, label, total }) => ({ label, total, get: (share: Pick<BreakdownShare, "parts" | "tax">) => share.parts[part] ?? 0 })),
    ...(taxes.length ? [{ label: gst, total: taxTotal, get: (share: Pick<BreakdownShare, "parts" | "tax">) => share.tax }] : []),
  ];
  const grouped = families.flatMap((family) => {
    const share = familyShares.find(({ familyId }) => familyId === family.id);
    if (!share) return [];
    const members = new Set(share.travellerIds);
    const people = groupShares({
      ...breakdown, travellers: travellers.filter(({ id }) => members.has(id)),
      shares: shares.filter(({ travellerId }) => members.has(travellerId)),
    });
    const subtotal = members.size > 1;
    return [{ family, share, people, subtotal, count: subtotal ? people.length + 1 : Math.max(1, people.length) }];
  });
  const columns = grouped.reduce((sum, group) => sum + group.count, 2);
  const table = columns <= 7;
  return <section className="cx-breakdown-people cx-b-breakdown-families">
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h3>{familyCopy.shares}</h3>
    {table && (
      // paryatech-ignore-next-line no-native-control -- Native column group and row scopes connect family and person pricing in print.
      <table className="cx-breakdown-table cx-b-family-table" style={{ "--cx-share-columns": columns } as CSSProperties}>
        <colgroup span={1} />
        {grouped.map(({ family, count }) => <colgroup key={family.id} span={count} />)}
        <colgroup span={1} />
        <thead>
          <tr><th scope="col" rowSpan={2}>₹ per person</th>
            {grouped.map(({ family, share, count, subtotal }) => <th key={family.id} colSpan={count} rowSpan={subtotal ? undefined : 2}
              scope={subtotal ? "colgroup" : "col"} className="cx-b-family-head">{family.name}<small><Amount value={share.total} /></small></th>)}
            <th scope="col" rowSpan={2}>Total</th>
          </tr>
          <tr>{grouped.flatMap(({ family, people, subtotal }) => subtotal ? [
            ...people.map((person) => <th scope="col" key={person.share.travellerId}>{heading(person)}
              {person.people.length === 1 && <small>{description(person.people[0])}</small>}</th>),
            <th scope="col" key={family.id} className="cx-b-family-subtotal">Family</th>,
          ] : [])}</tr>
        </thead>
        <tbody>{rows.map(({ label, total, get }) => <tr key={label}><th scope="row">{label}</th>
          {grouped.flatMap(({ family, people, share, subtotal }) => [
            ...subtotal ? people.map(({ share }) => <td key={share.travellerId}><Amount value={get(share)} compact /></td>) : [],
            <td key={`family/${family.id}`} className={subtotal ? "cx-b-family-subtotal" : undefined}><Amount value={get(share)} compact /></td>,
          ])}
          <td><Amount value={total} compact /></td></tr>)}</tbody>
        <tfoot><tr><th scope="row">Their total</th>
          {grouped.flatMap(({ family, people, share, subtotal }) => [
            ...subtotal ? people.map(({ share, people }) => <td key={share.travellerId}><Amount value={share.total} />
              {people.length > 1 && <small> × {people.length}</small>}</td>) : [],
            <td key={`family/${family.id}`} className={subtotal ? "cx-b-family-subtotal" : undefined}><Amount value={share.total} /></td>,
          ])}
          <td><Amount value={total} /></td></tr></tfoot>
      </table>
    )}
    <div className="cx-breakdown-cards cx-b-family-cards" data-table={table || undefined}>
      {grouped.map(({ family, share, people, subtotal }) => <article className="cx-breakdown-person" key={family.id}>
        <div className="cx-breakdown-line"><strong>{family.name}</strong><Amount value={share.total} /></div>
        <p>{family.people}</p>
        <ul className="cx-b-family-part-summary">{rows.filter(({ get }) => get(share) > 0).map(({ label, get }) =>
          <li key={label}>{label} <Amount value={get(share)} /></li>)}</ul>
        {subtotal && people.map((person) => <details className="cx-b-person-details" key={person.share.travellerId}>
          <summary><span>{heading(person)}{person.people.length === 1 && <small>{description(person.people[0])}</small>}</span>
            <Amount value={person.share.total} /><Icon name="chevron-down" size="sm" /></summary>
          {rows.filter(({ get }) => get(person.share) > 0).map(({ label, get }) => <Line key={label} value={get(person.share)}>{label}</Line>)}
        </details>)}
      </article>)}
    </div>
    {travellers.map((person) => {
      if (person.kind !== "infant" || shares.find((share) => share.travellerId === person.id)?.total !== 0) return null;
      const family = grouped.find(({ share }) => share.travellerIds.includes(person.id))?.family.name;
      return <p className="cx-breakdown-note" key={person.id}>
        {eLabel(person) ? family ? `The infant in ${family}` : "The infant" : `${person.name} (infant)`} travels free on this trip.</p>;
    })}
  </section>;
}

export function PriceBreakdown({ trip, expanded, onClose }: { trip: CustomerItinerary; expanded: boolean; onClose: () => void }) {
  const breakdown = trip.proposal.priceBreakdown;
  if (!breakdown) return null;
  const pending = breakdown.status === "pending";
  const { total, taxes, parts, tcs, fixed, optional } = breakdown;
  const familyShares = trip.familyPrices?.familyShares;
  const familyTcs = trip.payments?.billing === "per-family" ? trip.familyPrices?.tcsByFamily : undefined;
  const roomText = (text: string, travellerIds: string[]) => {
    if (!familyShares || !/^Room \d+ ·/.test(text)) return text;
    const share = familyShares.find((family) => travellerIds.length && travellerIds.every((id) => family.travellerIds.includes(id)));
    const name = trip.families.find(({ id }) => id === share?.familyId)?.name;
    return name && !text.includes(name) ? text.replace(" · ", ` · ${name}, `) : text;
  };
  const itemCount = parts.reduce((items, part) => items + part.items.length, 0);
  const compactPrint = breakdown.travellers.length <= 2 && itemCount <= 11;
  // A full first page of priced lines can end at a trip-part boundary. Start
  // the next part with context so a reader can pick it up on a loose page.
  const continuation = new Set<Breakdown["parts"][number]["part"]>();
  const detailRowsPerPage = 24;
  let detailRows = 0;
  if (!compactPrint) for (const group of parts) {
    if (detailRows >= detailRowsPerPage) {
      continuation.add(group.part);
      detailRows = 0;
    }
    detailRows += group.items.reduce((lines, item) => lines + 2 + (item.rows.length > 1 ? item.rows.length : 0), 0);
  }
  return <section className={"cx-breakdown" + (pending ? " cx-breakdown-pending" : "")} id="price-breakdown"
    role="region" aria-labelledby="cx-breakdown-heading" data-expanded={expanded || undefined}
    data-compact-print={compactPrint || undefined} data-dense-print={compactPrint && itemCount > 8 || undefined}>
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2 id="cx-breakdown-heading">{pending ? words.pendingOpen : words.title}</h2>
    {pending ? <p className="cx-breakdown-note">{breakdown.pending.length
      ? words.pending(breakdown.pending.map(({ title }) => title).join(", "), trip.firstName)
      : words.pendingGeneric(trip.firstName)}</p>
    : <>
      {!fixed && <p className="cx-breakdown-lede">{words.lede(money(total))}</p>}
      {fixed ? <p className="cx-breakdown-lede">{words.fixedQuote(trip.firstName)}</p>
        : trip.families.length > 1 && familyShares?.length ? <FamilyShares breakdown={breakdown} families={trip.families} familyShares={familyShares} />
        : <PersonShares breakdown={breakdown} />}
      <div className="cx-breakdown-detail" data-fixed={fixed || undefined}>
        {!fixed && <section className="cx-breakdown-parts">
          {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
          <h3>{words.parts}</h3>
          {parts.map(({ part, label, total, items }) => <section className="cx-breakdown-part" key={part} data-print-continuation={continuation.has(part) || undefined}>
            {continuation.has(part) && <p className="cx-paper cx-breakdown-continuation">{copy.breakdown.printContinued}</p>}
            {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
            <h4 className="cx-breakdown-line"><span>{label}</span><Amount value={total} /></h4>
            {items.map((item) => {
              const [first] = item.rows;
              const inline = item.rows.length === 1 && (item.part !== "stays" || /^Room \d+ ·/.test(first.text));
              const itemMeta = [item.when, item.detail, (item.sharedEqually || inline && item.part === "activities" && first?.travellerIds.length === 1 || trip.selection && inline && item.part === "stays") && first && roomText(first.text, first.travellerIds),
                inline && first?.each].filter(Boolean).join(" · ");
              return <div className="cx-breakdown-item" key={item.serviceId}>
                <Line className="cx-breakdown-item-title" value={item.total} included>{item.title}</Line>
                {itemMeta && <p>{itemMeta}</p>}
                {!item.sharedEqually && !inline && item.rows.filter(({ text }) => text).map((row, index) =>
                  <div className="cx-breakdown-subrow" key={index}>
                    <Line value={row.amount} included>{roomText(row.text, row.travellerIds)}{row.each && <small>{row.each}</small>}</Line>
                  </div>)}
              </div>;
            })}
          </section>)}
        </section>}
        <div className="cx-breakdown-summary">
          <section className="cx-breakdown-tax">
            {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
            <h3>{words.taxes}</h3>
            {taxes.map(({ id, label, amount }) => <Line value={amount} key={id}>{label}</Line>)}
            {breakdown.includedTaxNote && <p className="cx-breakdown-note">{breakdown.includedTaxNote}</p>}
            <Line value={total} className="cx-breakdown-total">{words.tripPrice}</Line>
            {tcs && <>
              <Line value={tcs.amount}>Plus TCS ({tcs.ratePercent}%)</Line>
              {familyTcs && trip.families.map(({ id, name }) => familyTcs[id] !== undefined && <Line key={id} value={familyTcs[id]}>{name}</Line>)}
              <p className="cx-breakdown-note">{words.tcsHelp}</p>
              <Line value={tcs.payable} className="cx-breakdown-total">{words.toPay}</Line>
            </>}
          </section>
          {optional.length > 0 && <section className="cx-breakdown-extras">
            {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
            <h3>{copy.notInPrice}</h3>
            {optional.map(({ serviceId, title, prices }) => <div className="cx-breakdown-extra" key={serviceId}>
              <strong>{title}</strong>
              <p>{prices ? prices.map(({ amount, who }, index) => <span key={who}>{index > 0 && " · "}<Amount value={amount} /> {who}</span>)
                : copy.optional("", trip.firstName)}</p>
              <div><span className="cx-breakdown-tag">Not included</span>
                {trip.whatsappChanges && <WhatsAppLink className="cx-screen" href={trip.whatsappChanges}>Ask {trip.firstName} to add it</WhatsAppLink>}</div>
            </div>)}
          </section>}
          {!fixed && <p className="cx-breakdown-note">{breakdown.roundingNote && words.rounding + " "}{words.method}</p>}
        </div>
      </div>
      {!trip.selection && <PrintSignoff trip={trip} />}
    </>}
    <button type="button" className="cx-breakdown-close cx-screen" onClick={onClose}>{words.close}<Icon name="chevron-up" /></button>
  </section>;
}
