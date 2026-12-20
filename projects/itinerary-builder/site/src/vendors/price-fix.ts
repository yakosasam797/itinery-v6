import type { QuoteRequest, QuoteResult } from "../supply";
import { extraSections } from "./extra-model";
import { matrices, matrixCells } from "./matrix-model";
import type { EditorCard } from "./model";
import type { RateTab } from "./routes";

export type FixTarget = { tab: RateTab; focus?: string; edit?: boolean };
export function priceFixTarget(reason: string, card: EditorCard, request: QuoteRequest, result: QuoteResult): FixTarget {
  if (request.kind === "stay" && result.roomingIssues?.some(({ message }) => message === reason))
    return { tab: "test" };
  if (
    /eligib|outside its validity|choose a room|one extra bed per child|party|capacity|bags|seats|enter a valid|unavailable|guests need|adult to each room|exceeds the occupancy/i.test(
      reason,
    ) &&
    !/missing|confirm/i.test(reason)
  )
    return { tab: "test" };
  if (/GST|markup/i.test(reason)) return { tab: "taxes", edit: true };
  const normalized = reason.toLowerCase();
  const extra = extraSections(card)
    .flatMap((section) => section.rows)
    .find(
      (row) =>
        (row.amount === null || row.hint === "Confirm applicable dates" || row.type === "availability" || row.type === "minimum-nights") &&
        (normalized.includes(row.name.toLowerCase()) ||
          (row.type === "guest" && /guest|child age|infant rate|extra adult/.test(normalized))),
    );
  if (extra) return { tab: "extras", edit: true, focus: "extra:" + extra.id };
  if (/guest|supplement|tolls|charge|minimum stay|closed on/i.test(reason))
    return { tab: "extras", edit: true };
  if (request.kind === "stay" && /no season|conflicting dates/i.test(reason))
    return { tab: "prices", edit: true, focus: "seasons" };
  for (const spec of matrices(card)) {
    if (request.kind === "visa" && spec.id !== "visa-" + request.productId) continue;
    if (request.kind === "activity" && request.method && !spec.id.endsWith(request.method)) continue;
    if (
      request.kind === "stay" &&
      (reason.toLowerCase().includes("weekend") ? spec.id !== "weekend" : spec.id !== "rooms")
    )
      continue;
    const cell = matrixCells(spec).find(({ row, group, column }) => {
      if (spec.offered && !spec.offered(row.id, group.id, column.id)) return false;
      if (spec.get(row.id, group.id, column.id) != null) return false;
      if (request.kind === "stay")
        return (
          request.roomTypeId === row.id &&
          (spec.id === "weekend" || request.mealPlanId === column.id) &&
          (normalized.includes(group.name.toLowerCase()) ||
            result.lines.some(
              (line) => line.amount === null && line.season === group.name && line.taxScope === "room",
            ))
        );
      if (request.kind === "visa") {
        const age = normalized.match(/ for (adult|child|infant) applicants/)?.[1];
        return (
          normalized.includes(column.label.toLowerCase()) &&
          normalized.includes(group.name.toLowerCase()) &&
          (!age || row.id.endsWith(":" + age)) &&
          row.id.startsWith(
            request.processing === "express" && /express/.test(normalized) ? "express" : "standard",
          )
        );
      }
      if (request.kind === "transport") {
        if (spec.id === "excess")
          return column.id === request.vehicleId && normalized.includes(row.label.toLowerCase());
        if (spec.id === "outstation" || spec.id === "daily")
          return (
            row.id === request.vehicleId && normalized.includes(column.label.toLowerCase().split(" /")[0])
          );
        return (
          (row.id === request.routeId || row.id === request.packageId) && column.id === request.vehicleId
        );
      }
      return (
        request.kind === "activity" &&
        row.id === request.optionId &&
        (normalized.includes(column.label.toLowerCase()) ||
          (request.rateId && column.id.includes(request.rateId.toLowerCase())))
      );
    });
    if (cell) return { tab: "prices", focus: cell.availableKey, edit: true };
  }
  return { tab: "prices", edit: true };
}
