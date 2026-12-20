import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BoardViewSwitch } from "./BoardViewSwitch";

describe("BoardViewSwitch", () => {
  it("defaults to the current DS toolbar height", () => {
    render(<BoardViewSwitch value="list" onValueChange={() => {}} />);
    expect(screen.getByRole("radiogroup", { name: "View" })).toHaveClass("pt-segmented--toolbar");
  });
  it("uses the search-height size while retaining keyboard selection and its accessible name", async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    render(<BoardViewSwitch size="toolbar" aria-label="Query layout" value="board" onValueChange={change} />);
    expect(screen.getByRole("radiogroup", { name: "Query layout" })).toHaveClass("pt-segmented--toolbar");
    screen.getByRole("radio", { name: "Board" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(change).toHaveBeenCalledWith("list");
    expect(screen.getByRole("radio", { name: "List" })).toHaveFocus();
  });
});
