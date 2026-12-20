import { useEffect, useRef } from "react";
import {
  EmptyState,
  MinorRateMatrix,
  Panel,
  type MinorRateMatrixValues,
  type MinorRateValue,
} from "@paryatech/ui";
import type { ReactNode } from "react";
import type { Amount } from "../supply";
import { matrices, matrixCells, visaFeesByPeriod, type MatrixSpec } from "./matrix-model";
import { RateMatrixView } from "./RateMatrixView.gap";
import type { EditorCard } from "./model";

export type CardChange = (change: (draft: EditorCard) => void) => void;
export function minorUnitsPerMajor(currency: string) {
  // paryatech-ignore-next-line no-direct-intl-format -- Read ISO currency precision for conversion. The DS formats the amount.
  const digits = new Intl.NumberFormat("en-IN", { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits;
  return 10 ** (digits ?? 2);
}
function toMinor(value: Amount | undefined, unavailable: boolean, scale: number): MinorRateValue {
  return unavailable
    ? { state: "na" }
    : value == null
      ? { state: "blank" }
      : value === 0
        ? { state: "free" }
        : { state: "price", amountMinor: BigInt(value) * BigInt(scale) };
}
export function valuesFor(card: EditorCard, spec: MatrixSpec): MinorRateMatrixValues {
  const unavailable = new Set(card.notOffered);
  const scale = minorUnitsPerMajor(card.currency);
  return Object.fromEntries(
    matrixCells(spec).map(({ row, group, column, key, availableKey }) => {
      const value = spec.get(row.id, group.id, column.id);
      const absent = spec.offered ? !spec.offered(row.id, group.id, column.id) : false;
      return [key, toMinor(value, absent || unavailable.has(availableKey), scale)];
    }),
  );
}

export function PriceMatrix({
  card,
  baseline,
  spec,
  editing,
  onChange,
  focus,
  actions,
  header,
  onInvalid,
  emptyAction,
  title = spec.title,
  showGroups,
  footer,
}: {
  card: EditorCard;
  baseline?: EditorCard;
  spec: MatrixSpec;
  editing: boolean;
  onChange: CardChange;
  focus?: string;
  actions?: ReactNode;
  header?: ReactNode;
  onInvalid: (message: string) => void;
  emptyAction?: ReactNode;
  title?: string;
  showGroups?: boolean;
  footer?: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const values = valuesFor(card, spec);
  const split = editing && card.kind === "stay" && spec.groups.reduce((sum, group) => sum + group.columns.length, 0) > 8;
  const grids = split ? spec.groups.map((group) => ({ ...spec, groups: [{
    ...group, columns: group.columns.map(({ id, label }) => ({ id, label })),
  }] })) : [spec];
  const baselineMatrix = baseline ? matrices(baseline).find((item) => item.id === spec.id) : undefined;
  const baselineSpec = baselineMatrix && spec.origin ? visaFeesByPeriod(baselineMatrix) : baselineMatrix;
  const cells = matrixCells(spec);
  useEffect(() => {
    if (!editing || !focus) return;
    const gridIndex = grids.findIndex((grid) => matrixCells(grid).some((cell) => cell.availableKey === focus));
    const entry = gridIndex >= 0 ? matrixCells(grids[gridIndex]).find((cell) => cell.availableKey === focus) : undefined;
    if (!entry && focus !== spec.id) return;
    const frame = requestAnimationFrame(() => {
      const row = entry
        ? panel.current?.querySelectorAll('[role="grid"]')[gridIndex]?.querySelectorAll('[role="row"]:has([role="gridcell"])')[entry.r]
        : undefined;
      const cell = entry && row?.querySelectorAll<HTMLElement>('[role="gridcell"]')[entry.c];
      if (cell) {
        cell.dataset.vendorFocus = "true";
        cell.focus();
        cell.addEventListener("blur", () => delete cell.dataset.vendorFocus, { once: true });
      } else panel.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
    // Matrix data updates during typing. Only a new navigation target should move focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, focus, spec.id]);
  const priced = Object.values(values).filter((value) => value.state !== "blank").length;
  const na = Object.values(values).filter((value) => value.state === "na").length;
  return (
    <section
      ref={panel}
      tabIndex={-1}
      className="vendors-matrix-section"
      aria-label={title + " section"}
    >
      <Panel
        title={title}
        meta={
          cells.length
            ? <span className="vendors-panel-meta">{priced - na} of {cells.length - na} priced{na ? " · " + na + " not offered" : ""}</span>
            : undefined
        }
        actions={actions}
        padding="none"
        footer={
          editing || spec.id === "weekend" || footer ? (
            <div className="vendors-stack vendors-matrix-footer">
              {editing && <p>Type N/A for not offered, 0 for free. Paste from Excel works.</p>}
              {spec.id === "weekend" && <p>Leave empty for no weekend uplift.</p>}
              {footer}
            </div>
          ) : undefined
        }
      >
        {header}
        {spec.rows.length && spec.groups.some((group) => group.columns.length) ? (
          editing ? grids.map((grid) => <MinorRateMatrix
            key={grid.groups[0]?.id}
            className="vendors-matrix-edit"
            aria-label={split ? title + " · " + grid.groups[0].name : title}
            rows={spec.rows}
            groups={grid.groups.map((group) => card.kind === "stay" ? { ...group, ranges: undefined } : group)}
            currency={card.currency}
            trimWholeAmounts
            rowHeaderLabel={spec.rowHeaderLabel}
            unit={spec.unit}
            mode={editing ? "edit" : "view"}
            dashState="blank"
            values={values}
            baseline={baseline && baselineSpec ? valuesFor(baseline, baselineSpec) : undefined}
            onValuesChange={(next, changed) => {
              const scale = minorUnitsPerMajor(card.currency);
              if (
                changed.some((key) => {
                  const value = next[key];
                  return (
                    value?.state === "price" &&
                    (value.amountMinor % BigInt(scale) !== 0n ||
                      value.amountMinor / BigInt(scale) > BigInt(Number.MAX_SAFE_INTEGER))
                  );
                })
              ) {
                onInvalid("Use whole " + card.currency + " amounts for " + spec.title.toLowerCase() + ".");
                return;
              }
              onChange((draft) => {
                const matrix = matrices(draft).find((item) => item.id === spec.id);
                if (!matrix) return;
                const unavailable = new Set(draft.notOffered);
                for (const { row, group, column, key, availableKey } of cells) {
                  const original = spec.origin?.(row.id, group.id, column.id) ?? [row.id, group.id, column.id] as const;
                  if (
                    !changed.includes(key) ||
                    (matrix.offered && !matrix.offered(...original))
                  )
                    continue;
                  const value = next[key];
                  if (value?.state === "na") unavailable.add(availableKey);
                  else unavailable.delete(availableKey);
                  const amount =
                    value?.state === "price"
                      ? Number(value.amountMinor / BigInt(scale))
                      : value?.state === "free"
                        ? 0
                        : null;
                  matrix.set(...original, amount);
                }
                draft.notOffered = unavailable.size ? [...unavailable] : undefined;
              });
            }}
          />) : <RateMatrixView
            label={title} currency={card.currency} rows={spec.rows} groups={spec.groups} values={values}
            rowHeaderLabel={spec.rowHeaderLabel} unit={spec.unit} showGroups={showGroups}
          />
        ) : (
          <EmptyState
            size="sm"
            icon="receipt"
            title={"No " + spec.rowHeaderLabel.toLowerCase() + " prices yet"}
            action={emptyAction}
          />
        )}
      </Panel>
    </section>
  );
}
