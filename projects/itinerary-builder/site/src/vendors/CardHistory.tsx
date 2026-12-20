import { useState } from "react";
import { ActivityTimeline, Button, Money, Panel } from "@paryatech/ui";
import type { RateCard, RateCardSnapshot } from "../supply";
import { matrices, matrixCells } from "./matrix-model";
import type { EditorCard } from "./model";

type Difference = { label: string; before: number | string | null; after: number | string | null };
function gridValues(card: EditorCard) {
  const na = new Set(card.notOffered);
  return new Map(
    matrices(card).flatMap((spec) =>
      matrixCells(spec).map(
        ({ row, group, column, availableKey }) =>
          [
            availableKey,
            {
              label: [row.label, column.label, group.name].join(" · "),
              amount: na.has(availableKey) ? "N/A" : (spec.get(row.id, group.id, column.id) ?? null),
            },
          ] as const,
      ),
    ),
  );
}
export function priceDifferences(before: EditorCard, after: EditorCard): Difference[] {
  const older = gridValues(before);
  const newer = gridValues(after);
  return [...new Set([...older.keys(), ...newer.keys()])].flatMap((key) => {
    const left = older.get(key),
      right = newer.get(key);
    return (left?.amount ?? null) !== (right?.amount ?? null)
      ? [
          {
            label: right?.label ?? left?.label ?? key,
            before: left?.amount ?? null,
            after: right?.amount ?? null,
          },
        ]
      : [];
  });
}
type EditDiff = { prices: Difference[]; sections: string[] };
export function cardDiff(before: EditorCard, after: EditorCard): EditDiff {
  const prices = priceDifferences(before, after);
  const sections: string[] = [];
  if (before.name !== after.name) sections.push("Name");
  if (before.validFrom !== after.validFrom || before.validTo !== after.validTo) sections.push("Validity");
  if (JSON.stringify(before.tax) !== JSON.stringify(after.tax) || before.taxReason !== after.taxReason)
    sections.push("GST");
  if (before.markupPercent !== after.markupPercent) sections.push("Markup");
  if (before.notes !== after.notes) sections.push("Notes");
  if (JSON.stringify(before.pricing) !== JSON.stringify(after.pricing) && !prices.length)
    sections.push(
      before.pricing.kind === "stay" &&
        after.pricing.kind === "stay" &&
        JSON.stringify(before.pricing.seasons) !== JSON.stringify(after.pricing.seasons)
        ? "Seasons"
        : "Pricing setup or charges",
    );
  return { prices, sections };
}

function ChangeDetails({
  summary,
  diffs,
  currency,
}: {
  summary: string;
  diffs: Difference[];
  currency: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const amount = (value: Difference["before"]) =>
    typeof value === "number" ? (
      value === 0 ? (
        "Free"
      ) : (
        <Money value={value} currency={currency} size="sm" />
      )
    ) : (
      (value ?? "—")
    );
  return (
    <div className="vendors-stack">
      <p>{summary}</p>
      {diffs.length > 0 && (
        <ul className="vendors-history-list">
          {diffs.slice(0, expanded ? diffs.length : 3).map((diff, index) => (
            <li key={index}>
              {diff.label} {amount(diff.before)} → {amount(diff.after)}
            </li>
          ))}
        </ul>
      )}
      {diffs.length > 3 && (
        <div>
          <Button variant="link" onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show fewer" : "Show " + (diffs.length - 3) + " more"}
          </Button>
        </div>
      )}
    </div>
  );
}

function snapshotCard(snapshot: Readonly<RateCardSnapshot>, revision: number): EditorCard {
  return { ...snapshot, revision, history: [] };
}
export function CardHistory({ card }: { card: RateCard }) {
  return (
    <Panel title="History" padding="none">
      <p className="vendors-panel-fields vendors-muted">
        Proposals keep the prices they were priced with. Saving here doesn’t change sent proposals.
      </p>
      <ActivityTimeline
        groupByDay
        emptyText="No changes yet"
        items={[...card.history].reverse().map((entry) => {
          const nextEntry = card.history.find((next) => next.revision === entry.revision + 1);
          const after = nextEntry?.previousSnapshot
            ? snapshotCard(nextEntry.previousSnapshot, entry.revision)
            : card;
          const diffs = entry.previousSnapshot
            ? priceDifferences(snapshotCard(entry.previousSnapshot, entry.revision - 1), after)
            : [];
          const created = !entry.previousSnapshot;
          const copied = created && Boolean(card.clonedFrom);
          const legacyFixture = card.source.illustrative && created && entry.who === "Fixture import";
          const actor = legacyFixture ? "Vimal Joseph" : entry.who;
          const tax = entry.changedFields.includes("tax") || entry.changedFields.includes("markupPercent");
          return {
            id: String(entry.revision),
            at: entry.when,
            title:
              actor +
              (copied
                ? " copied a rate card"
                : created
                  ? " created this card"
                  : diffs.length
                    ? " saved prices"
                    : " saved the rate card"),
            actor: { name: actor },
            icon: copied ? "duplicate" : created ? "plus" : tax ? "percent" : "pencil",
            description: (
              <ChangeDetails
                summary={legacyFixture ? "Created rate card" : entry.summary}
                diffs={diffs}
                currency={card.currency}
              />
            ),
          };
        })}
      />
    </Panel>
  );
}
