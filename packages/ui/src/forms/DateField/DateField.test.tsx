import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DateField } from "./DateField";
describe("DateField", () => {
  it("opens one DS calendar and selects a civil date with bounds", async () => {
    const user = userEvent.setup(); const onValueChange = vi.fn();
    render(<DateField label="Travel date" value="2026-12-12" onValueChange={onValueChange} min="2026-12-10" />);
    await user.click(screen.getByRole("button", { name: "Choose travel date" }));
    expect(screen.getAllByRole("grid")).toHaveLength(1);
    await user.click(screen.getByRole("gridcell", { name: /15 December/ }));
    expect(onValueChange).toHaveBeenCalledWith("2026-12-15");
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });
  it("opens by keyboard and preserves an uncontrolled selected value", async () => {
    const user = userEvent.setup(); render(<DateField label="Travel date" />);
    await user.click(screen.getByLabelText("Travel date"));
    await user.keyboard("{ArrowDown}");
    const day = screen.getAllByRole("gridcell").find((cell) => cell.getAttribute("tabindex") === "0")!;
    const expected = day.getAttribute("data-date"); day.focus(); await user.keyboard("{Enter}");
    expect(document.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe(expected);
  });
  it("formats dates at rest, edits dd/mm/yyyy and serializes only the civil date", async () => {
    const user = userEvent.setup();
    const { container } = render(<form><DateField label="Departure" name="departure" /></form>);
    const input = screen.getByLabelText("Departure");
    await user.type(input, "12/10/2026");
    expect(input).toHaveValue("12/10/2026");
    await user.tab();
    expect(input).toHaveValue("12 Oct 2026");
    expect(new FormData(container.querySelector("form")!).get("departure")).toBe("2026-10-12");
    await user.click(input);
    expect(input).toHaveValue("12/10/2026");
  });
  it("rejects impossible dates, bounds and required values with focus and an explanation", async () => {
    const user = userEvent.setup(); const submit = vi.fn();
    const { container } = render(<form onSubmit={submit}><DateField label="Departure" required min="2026-10-10" max="2026-10-20" /><button>Save</button></form>);
    const input = screen.getByLabelText("Departure");
    await user.type(input, "31/02/2026"); await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).not.toHaveBeenCalled(); expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription("Enter a valid date as dd/mm/yyyy.");
    await user.clear(input); await user.type(input, "09/10/2026");
    expect(container.querySelector<HTMLInputElement>('input[type="date"]')!.checkValidity()).toBe(false);
    expect(input).toHaveAccessibleDescription("Choose a date on or after 10 Oct 2026.");
    await user.clear(input); fireEvent.blur(input); expect(input).toHaveAccessibleDescription("Choose a date.");
    await user.type(input, "12/10/2026"); expect(container.querySelector<HTMLInputElement>('input[type="date"]')!.checkValidity()).toBe(true);
  });

  it("allows an empty optional date but blocks partial text and date-step mismatch", async () => {
    const user = userEvent.setup(); const submit = vi.fn();
    const { container } = render(<form onSubmit={(event) => { event.preventDefault(); submit(); }}><DateField label="Optional date" name="date" min="2026-10-10" step={2} optional /><button>Save</button></form>);
    await user.click(screen.getByRole("button", { name: "Save" })); expect(submit).toHaveBeenCalledTimes(1);
    const input = screen.getByLabelText("Optional date (optional)");
    await user.type(input, "12/10/"); await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).toHaveBeenCalledTimes(1); expect(input).toHaveFocus();
    await user.clear(input); await user.type(input, "11/10/2026"); await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).toHaveBeenCalledTimes(1); expect(input).toHaveAccessibleDescription("Choose a date that matches the allowed interval.");
    await user.clear(input); await user.type(input, "12/10/2026"); await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).toHaveBeenCalledTimes(2); expect(new FormData(container.querySelector("form")!).get("date")).toBe("2026-10-12");
  });

  it("clears a controlled civil model on invalid edits without erasing its draft, and follows external resets", async () => {
    const user = userEvent.setup();
    function Harness() { const [date, setDate] = useState("2026-10-12"); return <><DateField label="Date" value={date} onValueChange={setDate} /><output aria-label="Civil value">{date || "empty"}</output><button onClick={() => setDate("2026-11-01")}>Reset date</button></>; }
    render(<Harness />); const input = screen.getByLabelText("Date");
    await user.click(input); (input as HTMLInputElement).setSelectionRange(0, 10); await user.keyboard("31/02/2026");
    expect(screen.getByLabelText("Civil value")).toHaveTextContent("empty"); expect(input).toHaveValue("31/02/2026");
    await user.clear(input); await user.type(input, "12/10/");
    expect(input).toHaveValue("12/10/"); expect(screen.getByLabelText("Civil value")).toHaveTextContent("empty");
    await user.type(input, "2026"); expect(screen.getByLabelText("Civil value")).toHaveTextContent("2026-10-12");
    await user.click(screen.getByRole("button", { name: "Reset date" })); expect(input).toHaveValue("1 Nov 2026");
  });

  it("keeps numeric display through focus, blur and calendar selection while serializing civil dates", async () => {
    const user = userEvent.setup();
    function Numeric() { const [value, setValue] = useState("2026-12-12"); return <form><DateField label="Numeric departure" name="departure" displayFormat="numeric" value={value} onValueChange={setValue} min="2026-12-10" /><button type="button">Next</button></form>; }
    const { container } = render(<Numeric />);
    const input = screen.getByLabelText("Numeric departure");
    expect(input).toHaveValue("12/12/2026");
    await user.click(input); await user.clear(input); await user.type(input, "14/12/2026");
    await user.tab(); expect(input).toHaveValue("14/12/2026");
    expect(new FormData(container.querySelector("form")!).get("departure")).toBe("2026-12-14");
    await user.click(screen.getByRole("button", {name: "Choose numeric departure"}));
    await user.click(screen.getByRole("gridcell", {name: /15 December/}));
    await user.click(screen.getByRole("button", {name: "Next"}));
    expect(input).toHaveValue("15/12/2026");
    expect(new FormData(container.querySelector("form")!).get("departure")).toBe("2026-12-15");
  });
  it("uses numeric bounds copy and preserves invalid, required and disabled semantics", async () => {
    const user = userEvent.setup();
    render(<DateField label="Bounded numeric" displayFormat="numeric" min="2026-10-10" max="2026-10-20" required />);
    const input = screen.getByLabelText("Bounded numeric");
    await user.type(input, "09/10/2026"); fireEvent.blur(input);
    expect(input).toHaveAccessibleDescription("Choose a date on or after 10/10/2026.");
    expect(input).toBeInvalid();
    await user.clear(input); await user.type(input, "21/10/2026"); fireEvent.blur(input);
    expect(input).toHaveAccessibleDescription("Choose a date on or before 20/10/2026.");
    await user.clear(input); await user.type(input, "31/02/2026"); fireEvent.blur(input);
    expect(input).toHaveValue("31/02/2026"); expect(input).toHaveAccessibleDescription("Enter a valid date as dd/mm/yyyy.");
    await user.clear(input); fireEvent.blur(input); expect(input).toHaveAccessibleDescription("Choose a date.");
  });

});
