import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Stack } from "./Stack";

describe("Stack", () => {
  it("defaults to a column with the 8px gap step", () => {
    render(<Stack data-testid="stack">content</Stack>);
    const stack = screen.getByTestId("stack");
    expect(stack.tagName).toBe("DIV");
    expect(stack).toHaveClass("pt-stack", "pt-stack--column", "pt-stack--gap-2");
    expect(stack.className).not.toMatch(/align|justify|wrap|list/);
  });

  it("maps direction, gap, align, justify and wrap to classes, never inline styles", () => {
    render(
      <Stack data-testid="stack" direction="row" gap="1-5" align="center" justify="between" wrap className="placement">
        content
      </Stack>,
    );
    const stack = screen.getByTestId("stack");
    expect(stack).toHaveClass(
      "pt-stack--row",
      "pt-stack--gap-1-5",
      "pt-stack--align-center",
      "pt-stack--justify-between",
      "pt-stack--wrap",
      "placement",
    );
    expect(stack).not.toHaveAttribute("style");
  });

  it("renders a list without bullets when as is ul or ol", () => {
    render(
      <Stack as="ul" aria-label="Inclusions" gap="1">
        <li>Breakfast</li>
        <li>Airport transfers</li>
      </Stack>,
    );
    const list = screen.getByRole("list", { name: "Inclusions" });
    expect(list.tagName).toBe("UL");
    expect(list).toHaveClass("pt-stack--list");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
