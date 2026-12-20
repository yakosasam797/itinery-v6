import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SearchField } from "../SearchField/SearchField";

describe("SearchField", () => {
  function Harness({ onChange }: { onChange?: (v: string) => void }) {
    const [value, setValue] = useState("Koc");
    return (
      <SearchField
        value={value}
        onValueChange={(v) => {
          setValue(v);
          onChange?.(v);
        }}
        placeholder="Search vendors"
        shortcut="Ctrl K"
      />
    );
  }

  it("uses the placeholder as its accessible name and clears with the button", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole("searchbox", { name: "Search vendors" });
    expect(input).toHaveValue("Koc");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
    expect(screen.getByText("Ctrl K")).toBeInTheDocument();
  });

  it("clears on Escape and lets Escape propagate once empty", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    render(
      <div onKeyDown={(e) => e.key === "Escape" && outer()}>
        <Harness />
      </div>,
    );
    const input = screen.getByRole("searchbox");
    await user.click(input);
    await user.keyboard("{Escape}");
    expect(input).toHaveValue("");
    expect(outer).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(outer).toHaveBeenCalledTimes(1);
  });
  it("focuses the first visible search with / and ignores editable targets", () => {
    const rects = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    render(<><SearchField value="" onValueChange={() => {}} placeholder="Search customers" /><SearchField value="" onValueChange={() => {}} placeholder="Search locations" /><input aria-label="Notes" /></>);
    expect(screen.getAllByText("/")).toHaveLength(2);
    fireEvent.keyDown(document.body, { key: "/" });
    expect(screen.getByRole("searchbox", { name: "Search customers" })).toHaveFocus();
    const notes = screen.getByLabelText("Notes"); notes.focus();
    fireEvent.keyDown(notes, { key: "/" });
    expect(notes).toHaveFocus();
    rects.mockRestore();
  });
  it("keeps slash focus inside the active dialog", () => {
    const rects = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    render(<><SearchField value="" onValueChange={() => {}} placeholder="Search page" /><div role="dialog"><SearchField value="" onValueChange={() => {}} placeholder="Search dialog" /><button>Inside</button></div></>);
    fireEvent.keyDown(screen.getByRole("button", { name: "Inside" }), { key: "/" });
    expect(screen.getByRole("searchbox", { name: "Search dialog" })).toHaveFocus();
    rects.mockRestore();
  });

});
