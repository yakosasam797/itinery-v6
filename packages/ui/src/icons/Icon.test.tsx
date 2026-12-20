import { render, screen } from "@testing-library/react";
import { Icon } from "./Icon";
import { ICON_CATEGORIES, ICON_NAMES, isIconName, type IconName } from "./names";
import { ICON_REGISTRY } from "./registry";

describe("Icon", () => {
  it.each(ICON_NAMES.map((name) => [name]))("renders %s without the fallback", (name) => {
    const { container } = render(<Icon name={name} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("data-icon", name);
    expect(svg.querySelector("[data-fallback]")).toBeNull();
    expect(svg.childElementCount).toBeGreaterThan(0);
  });

  it("has a registry entry for every name and nothing extra", () => {
    expect(Object.keys(ICON_REGISTRY).sort()).toEqual([...ICON_NAMES].sort());
  });

  it("places every name in exactly one category", () => {
    const categorised = Object.values(ICON_CATEGORIES).flat();
    expect(categorised.slice().sort()).toEqual([...ICON_NAMES].sort());
    expect(new Set(categorised).size).toBe(categorised.length);
  });

  it("is decorative by default", () => {
    const { container } = render(<Icon name="search" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).not.toHaveAttribute("role");
    expect(svg).toHaveClass("pt-icon", "pt-icon--md");
  });

  it("exposes role=img with the label", () => {
    render(<Icon name="alert-triangle" label="Overdue" size="sm" />);
    const img = screen.getByRole("img", { name: "Overdue" });
    expect(img).not.toHaveAttribute("aria-hidden");
    expect(img).toHaveClass("pt-icon--sm");
  });

  it("marks heavy glyphs with data-weight", () => {
    const { container } = render(<Icon name="brand-caret" />);
    expect(container.querySelector("svg")).toHaveAttribute("data-weight", "strong");
  });

  it("falls back to a dashed square for unknown names from untyped callers", () => {
    const { container } = render(<Icon name={"nope" as IconName} />);
    expect(container.querySelector("[data-fallback]")).not.toBeNull();
  });

  it("isIconName narrows strings", () => {
    expect(isIconName("hotel")).toBe(true);
    expect(isIconName("fa-hotel")).toBe(false);
  });
});
