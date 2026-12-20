import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CustomerProposalPreview } from "../site/src/proposal/customer-proposal-preview";
import { customerPreviewLayout, customerPreviewLayouts, type CustomerPreviewLayout } from "../site/src/proposal/customer-preview-layouts";
import type { PlannerProposal } from "../site/src/proposal/direction-model";
import { customerTemplateExamples } from "../site/src/proposal/example-journey-atlas";
import { customerDocument, loadOperations, operationsStorageKey, quoteFor } from "../site/src/proposal/l-model";
import { activateV4Rates, reconcileV4Rates } from "../site/src/proposal/v4-rate-quotes";
import { seedSupply } from "../site/src/supply";

// jsdom cannot parse the print page margin boxes.
vi.mock(import("../site/src/proposal/customer/customer-print-content"), async (importOriginal) => ({
  ...await importOriginal(),
  PrintPageBrand: () => <></>,
}));

function sources(root: ParentNode, selector: string) {
  return [...root.querySelectorAll<HTMLImageElement>(selector)].map((image) => image.src);
}

function expectUniquePhotos(proposal: PlannerProposal, layout: CustomerPreviewLayout, complete = true) {
  const { container } = render(<CustomerProposalPreview proposal={proposal} layout={layout} complete={complete} showPdfControl={false} />);
  for (const button of container.querySelectorAll(".cx-day-media button[aria-expanded=false]")) fireEvent.click(button);

  const checkDocument = () => {
    const photos = sources(container, ".cx-picture img, .cx-cover-switcher img");
    expect(photos.length).toBeGreaterThan(proposal.days.length);
    expect(photos.filter((src, index) => photos.indexOf(src) !== index)).toEqual([]);
  };
  checkDocument();
  if (layout === "trip-guide" && proposal === customerTemplateExamples[layout]) {
    const choices = container.querySelectorAll(".cx-cover-switcher button");
    expect(choices).toHaveLength(5);
    for (const choice of choices) {
      fireEvent.click(choice);
      checkDocument();
    }
  }
  return container;
}

describe("customer itinerary photo placement", () => {
  it.each(customerPreviewLayouts)("assigns each $label photo to a single section", ({ value: layout }) => {
    const proposal = customerTemplateExamples[layout];
    const document = expectUniquePhotos(proposal, layout);
    if (layout === "journey-rajasthan") {
      const guestPhotos = sources(document, ".cx-guests img");
      expect(guestPhotos).toEqual(proposal.pastGuests?.map(({ src }) => new URL(src, window.location.href).href));
      expect(guestPhotos).toHaveLength(6);
      expect(document.querySelectorAll(".cx-day-lead img")).toHaveLength(proposal.days.length);
    }
  });

  it("assigns each photo in the fresh live Bali document to a single section", () => {
    localStorage.removeItem(operationsStorageKey);
    const supply = seedSupply();
    const [sample] = loadOperations(supply).records;
    const draft = activateV4Rates(reconcileV4Rates(sample, supply, sample.updated), supply);
    expectUniquePhotos(customerDocument(draft), customerPreviewLayout(draft.customerLayout), quoteFor(draft).complete);
  });
});
