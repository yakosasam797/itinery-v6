import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DescriptionList } from "./DescriptionList";

describe("DescriptionList", () => {
  it("uses dl / dt / dd semantics, pairs each key with its value and marks empty values", () => {
    const { container } = render(
      <DescriptionList
        items={[
          { label: "Vendor / business name", value: "Trailmakers Experiences" },
          { label: "Vendor ID", value: "V-TRAILMAKERS", mono: true },
          { label: "Country", value: "" },
          { label: "Notes", value: "Prefers WhatsApp", span: "full" },
        ]}
      />,
    );
    const dl = container.querySelector("dl");
    expect(dl).not.toBeNull();
    const terms = screen.getAllByRole("term");
    const definitions = screen.getAllByRole("definition");
    expect(terms).toHaveLength(4);
    expect(definitions).toHaveLength(4);
    expect(terms[1]).toHaveTextContent("Vendor ID");
    expect(definitions[1]).toHaveTextContent("V-TRAILMAKERS");
    expect(definitions[1]).toHaveClass("pt-description-list__value--mono");
    expect(definitions[2]).toHaveTextContent("—");
    expect(dl!.children[3]).toHaveClass("pt-description-list__item--full");
    // every dt/dd pair is grouped in a div that is a direct child of the dl
    for (const group of Array.from(dl!.children)) {
      expect(group.tagName).toBe("DIV");
      expect(group.firstElementChild?.tagName).toBe("DT");
      expect(group.lastElementChild?.tagName).toBe("DD");
    }
  });
});
