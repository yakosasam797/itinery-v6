import { coverDocument, resolvedCover, type CoverDraft } from "./customer/cover-content";
import type { CustomerPreviewLayout } from "./customer-preview-layouts";
import type { PlannerProposal } from "./direction-model";
import { customerTemplateExamples } from "./example-journey-atlas";
import { coverSuggestions } from "./l-model";
import type { OperationalProposal } from "./l-types";
import { withExampleOptions } from "./customer/example-options";
import { isVariantAL, isVariantE } from "./variant";

export const exampleContentNote = "Example content · your itinerary will replace this";

/** A draft with no services, notes or photos on any day has nothing to show a customer yet. */
export function hasNoItinerary(proposal: Pick<PlannerProposal, "days">) {
  return !proposal.days.some((day) =>
    day.services.length > 0 || day.description?.trim() || day.image || day.media?.length);
}

export function coverSuggestionsFor(proposal: PlannerProposal, source: OperationalProposal, layout: CustomerPreviewLayout) {
  return coverSuggestions({ ...proposal, title: source.title, intro: source.intro, cover: source.cover }, layout);
}

/**
 * The one customer document staff preview: the builder canvas and "Open client preview" both render this,
 * so they always show the same trip, template example and prices.
 */
export function staffPreviewDocument({ proposal, source, layout, complete, cover, editingCover = false }: {
  /** `customerDocument(source, layout)` or the frozen version being previewed. */
  proposal: PlannerProposal;
  source: OperationalProposal;
  layout: CustomerPreviewLayout;
  /** Whether the proposal's own quote is complete. */
  complete: boolean;
  /** The cover on screen; defaults to the saved cover. */
  cover?: CoverDraft;
  /** The cover is being edited, so show the proposal's own cover even before it has an itinerary. */
  editingCover?: boolean;
}) {
  const empty = hasNoItinerary(proposal);
  const example = !isVariantAL() && empty && !editingCover && !source.coverEditor;
  const template = customerTemplateExamples[layout];
  const filled = { ...template, brandKit: proposal.brandKit, customerContact: proposal.customerContact ?? template.customerContact };
  // V4 · E: the canvas shows the example as its two families with both options, the same as "Example proposals".
  const document: PlannerProposal = example
    ? isVariantE() ? withExampleOptions(filled) : filled
    : coverDocument(proposal, cover ?? resolvedCover(coverSuggestionsFor(proposal, source, layout), source.coverEditor));
  return { document, example, empty, complete: (!isVariantAL() && empty) || complete };
}
