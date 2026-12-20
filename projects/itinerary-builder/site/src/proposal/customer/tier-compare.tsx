import type { CustomerFamilyView, CustomerTierView } from "../v4b/contracts";
import { optionCopy } from "./customer-copy";
import { money } from "./customer-itinerary";

type ComparisonRow = { label: string; values: (string | undefined)[]; numeric?: boolean };

export function TierCompare({ tiers, selected, families, familyId, planner, onlineUrl, onSelect, locked, paper = false, showNotes = false, logisticsOnly = false }: {
  tiers: CustomerTierView[];
  selected: CustomerTierView;
  families: CustomerFamilyView[];
  familyId?: string;
  planner: string;
  onlineUrl: string;
  onSelect?: (id: string) => void;
  locked?: boolean;
  paper?: boolean;
  showNotes?: boolean;
  logisticsOnly?: boolean;
}) {
  if (tiers.length < 2) return null;
  const price = (tier: CustomerTierView) => tier.priceBreakdown.status === "pending" ? optionCopy.pending : money(tier.quote.total);
  const rows: ComparisonRow[] = [
    { label: "Trip price", values: tiers.map(price), numeric: true },
    ...(logisticsOnly ? [] : families).flatMap((family): ComparisonRow[] => {
      const values = tiers.map((tier) => tier.priceBreakdown.familyShares?.find(({ familyId }) => familyId === family.id)?.total);
      return values.some((value) => value !== undefined)
        ? [{ label: family.name, values: values.map((value) => value === undefined ? undefined : money(value)), numeric: true }]
        : [];
    }),
  ];
  if (showNotes && tiers.some(({ note }) => note?.trim())) {
    rows.push({ label: "Option notes", values: tiers.map(({ note }) => note?.trim()) });
  }
  const slots = new Map(tiers.flatMap(({ stays }) => stays.map((stay) => [`${stay.startDay}-${stay.endDay}`, stay] as const)));
  const stayDifferences = [...slots].sort(([, a], [, b]) => a.startDay - b.startDay).flatMap(([slot, stay]): ComparisonRow[] => {
    const values = tiers.map((tier) => {
      const match = tier.stays.find((stay) => `${stay.startDay}-${stay.endDay}` === slot);
      return match && [match.title, match.roomType, logisticsOnly && match.mealPlan].filter(Boolean).join(" · ");
    });
    return new Set(values).size > 1 ? [{ label: [stay.location, `Days ${stay.startDay}–${stay.endDay}`].filter(Boolean).join(" · "), values }] : [];
  });
  const otherDifferences = tiers.map((tier, index) => tier.differsFrom.filter((line) => !stayDifferences.some((row) => {
    const changed = row.values[index];
    return changed && line.includes(":") && changed.includes(line.slice(line.indexOf(":") + 1).trim());
  })));
  const moveSlots = new Map(tiers.flatMap(({ transport }) => transport.filter(({ type }) => type !== "Flight")
    .map((move) => [move.tierGroup ?? move.id, move] as const)));
  const moveDifferences = [...moveSlots].sort(([, a], [, b]) => a.day - b.day).flatMap(([slot, move]): ComparisonRow[] => {
    const values = tiers.map(({ transport }) => {
      const match = transport.find((item) => (item.tierGroup ?? item.id) === slot);
      return match && [...new Set([match.title, match.route, match.detail].filter(Boolean))].join(" · ");
    });
    return new Set(values).size > 1 ? [{ label: `Transport · Day ${move.day}`, values }] : [];
  });
  const differences = [...stayDifferences, ...(logisticsOnly ? moveDifferences : Array.from(
    { length: Math.max(...otherDifferences.map((lines) => lines.length)) },
    (_, index) => ({ label: `Trip details ${index + 1}`, values: otherDifferences.map((lines) => lines[index]) }),
  ))];
  rows.push(...differences.slice(0, paper ? 8 : differences.length));
  const firstPayments = tiers.map(({ payments }) => {
    const payers = paper ? payments.payers : [payments.payers.find((payer) => payer.familyId === familyId) ?? payments.payers[0]];
    return payers.flatMap((payer) => payer?.steps[0] ? [money(payer.steps[0].pays)] : []).join(" · ");
  });
  if (!logisticsOnly && firstPayments.some(Boolean)) rows.push({ label: "First payment", values: firstPayments, numeric: true });
  if (!logisticsOnly && tiers.some((tier) => tier.priceBreakdown.tcs)) rows.push({ label: "TCS (claim back)",
    values: tiers.map(({ priceBreakdown }) => priceBreakdown.tcs && money(priceBreakdown.tcs.amount)), numeric: true });
  const shared = { activities: "activities", flights: "flights", transfers: "transfers", visa: "visa" } as const;
  const same = Object.entries(shared).filter(([part, name]) => {
    const values = tiers.map(({ priceBreakdown }) => priceBreakdown.parts.find((group) => group.part === part));
    if (values.some((value) => !value) || differences.some(({ values }) => values.some((value) => value?.toLowerCase().includes(name)))) return false;
    return new Set(values.map((value) => JSON.stringify(value))).size === 1;
  }).map(([, name]) => name);
  return <section id={paper ? "print-options" : "compare-options"} className={`cx-b-compare ${paper ? "cx-paper cx-b-compare-print" : "cx-screen"}`}
    aria-labelledby={paper ? "cx-print-options-heading" : "cx-compare-heading"}>
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2 id={paper ? "cx-print-options-heading" : "cx-compare-heading"}>{paper ? optionCopy.compareTitle : optionCopy.compare}</h2>
    <p>{optionCopy.compareLede(selected.name)}</p>
    <div className="cx-b-compare-scroll" tabIndex={paper ? undefined : 0} role={paper ? undefined : "region"}
      aria-label={paper ? undefined : optionCopy.compareTitle}>
      {/* paryatech-ignore-next-line no-native-control -- Native row and column scopes connect option prices and differences in screen and print. */}
      <table>
        <thead><tr><td />
          {tiers.map((tier) => <th scope="col" key={tier.id} data-selected={tier.id === selected.id || undefined}>
            {tier.name}{tier.recommended && <small>{optionCopy.recommended}</small>}
            {tier.id === selected.id && <small>{paper ? "This PDF" : "Showing now"}</small>}
            {!paper && !locked && tier.id !== selected.id && (logisticsOnly || tier.priceBreakdown.status !== "pending") &&
              /* paryatech-ignore-next-line no-native-control -- An inline customer option comparison action uses the same agency link style as nearby anchors. */
              <button type="button" onClick={() => onSelect?.(tier.id)}>{optionCopy.show}</button>}
          </th>)}</tr></thead>
        <tbody>{rows.map(({ label, values, numeric }, index) => <tr key={index} data-money={numeric || undefined}>
          <th scope="row">{label}</th>{values.map((value, column) => <td key={tiers[column].id}>{value || "—"}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {paper && differences.length > 8 && <p>+ {differences.length - 8} more differences. <a href={onlineUrl}>See your online proposal.</a></p>}
    {!logisticsOnly && same.length > 0 && <p>{optionCopy.same(new Intl.ListFormat("en-IN").format(same))}</p>}
    {paper && <p>{optionCopy.switchHint(planner)}</p>}
  </section>;
}
