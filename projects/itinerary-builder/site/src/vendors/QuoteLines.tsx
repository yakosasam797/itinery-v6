import { useState } from "react";
import { Button, DateText, ItemList, Money, TableFooter } from "@paryatech/ui";
import type { QuoteResult } from "../supply";

type Line = QuoteResult["lines"][number];
type Group = { line: Line; nights: Map<string, number>; amount: number | null };

function readableLabel(line: Line) {
  if (line.taxScope !== "guest") return line.label;
  return line.label.replace(" · no-bed", " · without bed").replace(" · extra-bed", " · extra bed").replace(" · existing-bed", " · existing bed");
}

export function groupedQuoteLines(result: QuoteResult): Group[] {
  const groups = new Map<string, Group>();
  for (const line of result.lines) {
    const nightly = result.kind === "stay" && line.date && (line.unit === "room-night" || line.unit === "guest-night");
    const key = nightly
      ? JSON.stringify([line.label, line.season, line.stayRoom?.roomType, line.stayRoom?.mealPlan,
          line.unit === "room-night" ? line.stayRoom?.occupancy : undefined, line.unitAmount])
      : line.id;
    const group = groups.get(key) ?? { line, nights: new Map<string, number>(), amount: 0 };
    if (nightly) group.nights.set(line.date!, (group.nights.get(line.date!) ?? 0) + line.quantity);
    group.amount = group.amount === null || line.amount === null ? null : group.amount + line.amount;
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function QuoteLines({ result, pageSize }: { result: QuoteResult; pageSize?: number }) {
  const [nightly, setNightly] = useState(false);
  const [page, setPage] = useState(1);
  const groups = groupedQuoteLines(result);
  const hasNightly = groups.some(({ nights }) => nights.size);
  const lines: Group[] = nightly
    ? result.lines.map((line) => ({ line, nights: new Map(), amount: line.amount }))
    : groups;
  const size = pageSize ?? Math.max(1, lines.length);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(lines.length / size)));
  const money = (value: number) => <Money value={value} currency={result.currency} />;
  return (
    <>
      <ItemList items={lines.slice((currentPage - 1) * size, currentPage * size).map(({ line, nights, amount }) => {
        const label = readableLabel(line);
        const counts = [...nights.values()];
        const perNight = counts[0];
        const regular = counts.every((count) => count === perNight);
        const units = line.unit === "room-night" ? "room" : "guest";
        const quantity = counts.reduce((sum, count) => sum + count, 0);
        const room = line.stayRoom?.index ?? line.basis.match(/^Room (\d+)/)?.[1];
        const grouped = nights.size > 0;
        return {
          id: line.id,
          label: grouped && line.unit === "room-night" && line.season ? label + " · " + line.season : label,
          meta: grouped ? (
            <>
              {line.unit === "room-night" && line.stayRoom?.occupancy && <>{line.stayRoom.occupancy} · </>}
              {regular
                ? `${perNight} ${units}${perNight === 1 ? "" : "s"} × ${nights.size} night${nights.size === 1 ? "" : "s"}`
                : `${quantity} ${units}-nights across ${nights.size} nights`}
              {line.unitAmount != null && <> · {money(line.unitAmount)}/{line.unit === "room-night" ? "night" : "guest-night"}</>}
            </>
          ) : (
            <>
              {line.date && <DateText value={line.date} />}
              {room && <> · Room {room}</>}
              {line.season && <> · {line.season}</>}
              {!line.date && !room && <> {line.quantity} × {line.unit}</>}
            </>
          ),
          value: amount !== null ? money(amount) : line.treatment === "actual" ? "At actuals" : <span aria-label="Not priced">—</span>,
        };
      })} />
      {lines.length > size && <TableFooter page={currentPage} pageSize={size} total={lines.length}
        noun={{ one: "charge", other: "charges" }} onPageChange={setPage} />}
      {hasNightly && <div className="vendors-panel-fields">
        <Button size="sm" variant="link" aria-expanded={nightly} onClick={() => { setNightly(!nightly); setPage(1); }}>
          {nightly ? "Hide nightly lines" : "Show nightly lines"}
        </Button>
      </div>}
    </>
  );
}
