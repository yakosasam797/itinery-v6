// DS-GAP: MinorRateMatrix (pricing, rate-card page recipe) has no per-cell annotation. The rate card needs a small dot on a
// printed value that looks wrong, with the reason on hover and for screen readers. `baseline` marks cells "changed", which is
// the wrong meaning. Proposed DS addition: `cellNotes?: Record<rateCellKey, { tone: "warning" | "info"; message: string }>`
// rendering a corner dot + Tooltip + visually hidden text. Until then this wrapper places the mark inside the DS cell (which is
// already position: relative) through a portal, without changing the grid's markup, styles or keyboard behaviour.
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MinorRateMatrix, Tooltip, rateCellKey, type MinorRateMatrixProps } from "@paryatech/ui";

interface Target { key: string; element: Element; reason: string }

export function FlaggedRateMatrix({ flags, ...props }: MinorRateMatrixProps & {
  /** rateCellKey(row, group, column) -> why the printed value needs a check. */
  flags: Readonly<Record<string, string>>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  // Rows carry no groups here, so data row r is aria-rowindex 3 + r (two header rows) and column i is aria-colindex 2 + i.
  const columns = props.groups.flatMap((group) => group.columns.map((column) => ({ group: group.id, column: column.id })));
  const signature = JSON.stringify([props.rows.map(({ id }) => id), columns, flags]);
  useLayoutEffect(() => {
    const grid = root.current;
    if (!grid) return;
    const found: Target[] = [];
    props.rows.forEach((row, r) => columns.forEach((column, i) => {
      const key = rateCellKey(row.id, column.group, column.column);
      const reason = flags[key];
      const element = reason && grid.querySelector(`[role="row"][aria-rowindex="${3 + r}"] [role="gridcell"][aria-colindex="${2 + i}"]`);
      if (element) found.push({ key, element, reason });
    }));
    setTargets(found);
    // The signature covers rows, columns and flags; the objects themselves are rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  return <div ref={root} className="g-flagged-matrix">
    <MinorRateMatrix {...props} />
    {targets.map(({ key, element, reason }) => createPortal(
      <Tooltip content={`Check: ${reason}`}>
        <span className="g-cell-flag" data-testid="g-cell-flag"><span className="g-hidden">, check: {reason}</span></span>
      </Tooltip>, element, key))}
  </div>;
}
