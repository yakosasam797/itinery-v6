// V4 · M one tab row (designer feedback 2026-11-28): the record's Overview, Costing and Activity open inside the
// builder, under its single tab row, instead of a second record tab row above it. The record page renders those
// sections as usual; on M they are portalled into the builder's main area (`#mb-record-view`).
import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { OperationTab } from "../l-model";
import type { LSection } from "../v4l/l-day-model";
import { isVariantN, isVariantR } from "../variant";

export const mRecordHostId = "mb-record-view";
/** Record sections that M shows under the builder's tab row. */
export type MRecordSection = Extract<OperationTab, "Overview" | "Costing" | "Activity" | "Settings" | "Preview">;
export const isMRecordSection = (section: OperationTab): section is MRecordSection =>
  section === "Overview" || section === "Costing" || section === "Activity" || (section === "Settings" && isVariantN())
    || (section === "Preview" && isVariantR());
/** The builder tab that stands for a record section (Costing is the builder's Costing tab). */
export type MTab = LSection | "places" | "services" | "overview" | "activity" | "preview" | "supplements";
const recordTabs = { Overview: "overview", Activity: "activity", Costing: "price", Settings: "trip", Preview: "preview" } as const;
export const mTabOf = (section: MRecordSection): MTab => recordTabs[section];

/** Puts the record section into the builder's main area when the builder is there; otherwise renders it in place. */
export function MRecordSlot({ on, children }: { on: boolean; children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setHost(on ? document.getElementById(mRecordHostId) : null); });
  if (!on) return <>{children}</>;
  return host ? createPortal(children, host) : null;
}
