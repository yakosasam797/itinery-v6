import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TimeField } from "./TimeField";
describe("TimeField", () => {
  it("accepts exact typed time and keeps civil local values", () => {
    const onValueChange = vi.fn();
    render(<TimeField label="Pickup time" value="06:30" onValueChange={onValueChange} min="05:00" max="22:00" required />);
    const input = screen.getByLabelText("Pickup time");
    expect(input).toHaveAttribute("type", "text");
    fireEvent.change(input, { target: { value: "07:45" } });
    expect(onValueChange).toHaveBeenLastCalledWith("07:45");
    expect(document.querySelector('input[type="time"]')).toHaveAttribute("min", "05:00");
  });
  it("offers all 24 hours and all 60 minutes, including an exact one-minute choice", async () => {
    const user = userEvent.setup();
    function Harness() { const [value, setValue] = useState("10:30"); return <TimeField label="Meeting time" value={value} onValueChange={setValue} />; }
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Choose meeting time" });
    await user.click(trigger);
    const hour = screen.getByRole("combobox", { name: "Hours" });
    expect(hour).toHaveFocus();
    await user.click(hour);
    expect(screen.getAllByRole("option")).toHaveLength(24);
    await user.click(screen.getByRole("option", { name: "11" }));
    expect(screen.getByLabelText("Meeting time")).toHaveValue("11:30");
    await user.click(screen.getByRole("combobox", { name: "Minutes" }));
    expect(screen.getAllByRole("option")).toHaveLength(60);
    await user.click(screen.getByRole("option", { name: "31" }));
    expect(screen.getByLabelText("Meeting time")).toHaveValue("11:31");
    expect(screen.queryByRole("combobox", { name: "Hours" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
  it("supports the two nested dropdowns with keyboard and restores outer trigger focus", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Pickup" value="10:30" onValueChange={change} />);
    const input = screen.getByLabelText("Pickup"); input.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("combobox", { name: "Hours" })).toHaveFocus();
    await user.keyboard("{Enter}{ArrowDown}{Enter}");
    expect(change).toHaveBeenLastCalledWith("11:30");
    expect(screen.getByRole("combobox", { name: "Hours" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("combobox", { name: "Minutes" })).toHaveFocus();
    await user.keyboard("{Enter}{ArrowDown}{Enter}");
    expect(change).toHaveBeenLastCalledWith("11:31");
    expect(screen.getByRole("button", { name: "Choose pickup" })).toHaveFocus();
  });
  it("previews the earliest valid empty time without emitting, then lets the same previewed minute be selected", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Start" min="09:17" max="10:05" onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Choose start" }));
    expect(screen.getByRole("combobox", { name: "Hours" })).toHaveTextContent("09");
    expect(screen.getByRole("combobox", { name: "Minutes" })).toHaveTextContent("17");
    expect(change).not.toHaveBeenCalled();
    await user.click(screen.getByRole("combobox", { name: "Minutes" }));
    await user.click(screen.getByRole("option", { name: "17" }));
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenLastCalledWith("09:17");
    expect(screen.getByLabelText("Start")).toHaveValue("09:17");
  });
  it("chooses only valid bounded pairs when changing an hour with an unavailable minute", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Office" value="10:05" min="09:17" max="10:05" onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Choose office" }));
    await user.click(screen.getByRole("combobox", { name: "Hours" }));
    expect(screen.getByRole("option", { name: "08" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "11" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("option", { name: "09" }));
    expect(change.mock.calls).toEqual([["09:17"]]);
    await user.click(screen.getByRole("combobox", { name: "Minutes" }));
    expect(screen.getByRole("option", { name: "16" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "17" })).not.toHaveAttribute("aria-disabled");
    await user.keyboard("{Escape}{Escape}");
    expect(screen.getByRole("button", { name: "Choose office" })).toHaveFocus();
  });
  it("respects second-based intervals in the hour and minute options", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Slot" min="09:17" max="11:00" step={90} value="09:17" onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Choose slot" }));
    await user.click(screen.getByRole("combobox", { name: "Minutes" }));
    expect(screen.getByRole("option", { name: "18" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "20" })).not.toHaveAttribute("aria-disabled");
    await user.click(screen.getByRole("option", { name: "20" }));
    expect(change).toHaveBeenLastCalledWith("09:20");
  });
  it("supports native overnight windows for typing, dropdown bounds and form serialization", async () => {
    const user = userEvent.setup(); const { container } = render(<form id="night"><TimeField label="Night pickup" name="pickup" min="22:00" max="02:00" /><button>Save</button></form>);
    const input = screen.getByLabelText("Night pickup") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "00:17" } });
    expect(input.checkValidity()).toBe(true);
    expect(new FormData(container.querySelector("form")!).get("pickup")).toBe("00:17");
    fireEvent.change(input, { target: { value: "12:00" } });
    expect(input.checkValidity()).toBe(false);
    fireEvent.change(input, { target: { value: "23:59" } });
    expect(input.checkValidity()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Choose night pickup" }));
    await user.click(screen.getByRole("combobox", { name: "Hours" }));
    expect(screen.getByRole("option", { name: "12" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "23" })).not.toHaveAttribute("aria-disabled");
  });
  it("disables hours with no valid minute rather than emitting a stepped out-of-range pair", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Sparse" min="09:17" max="10:05" step={7200} onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Choose sparse" }));
    await user.click(screen.getByRole("combobox", { name: "Hours" }));
    expect(screen.getByRole("option", { name: "10" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("option", { name: "09" }));
    expect(change.mock.calls).toEqual([["09:17"]]);
  });
  it("lets an empty field commit the previewed 00 hour then 00 minute by pointer", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Midnight" onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Choose midnight" }));
    expect(change).not.toHaveBeenCalled();
    await user.click(screen.getByRole("combobox", { name: "Hours" }));
    await user.click(screen.getByRole("option", { name: "00" }));
    expect(change.mock.calls).toEqual([["00:00"]]);
    expect(screen.getByRole("combobox", { name: "Hours" })).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Minutes" }));
    await user.click(screen.getByRole("option", { name: "00" }));
    expect(change.mock.calls).toEqual([["00:00"], ["00:00"]]);
    expect(screen.getByLabelText("Midnight")).toHaveValue("00:00");
    expect(screen.getByRole("button", { name: "Choose midnight" })).toHaveFocus();
    expect(screen.queryByRole("combobox", { name: "Hours" })).not.toBeInTheDocument();
  });
  it("commits the previewed minimum with keyboard and preserves named external form/ref semantics", async () => {
    const user = userEvent.setup(); const change = vi.fn(); const ref = { current: null as HTMLInputElement | null };
    const { container } = render(<><form id="schedule" /><TimeField ref={ref} label="Earliest" name="time" form="schedule" min="09:07" max="09:10" required onValueChange={change} /></>);
    expect(ref.current).toBe(screen.getByLabelText("Earliest"));
    ref.current!.focus(); await user.keyboard("{ArrowDown}");
    expect(change).not.toHaveBeenCalled();
    await user.keyboard("{Enter}{Enter}");
    expect(change).toHaveBeenLastCalledWith("09:07");
    await user.tab(); await user.keyboard("{Enter}{Enter}");
    expect(screen.getByRole("button", { name: "Choose earliest" })).toHaveFocus();
    const form = container.querySelector("form")!;
    expect(new FormData(form).get("time")).toBe("09:07");
    expect(form.checkValidity()).toBe(true);
  });
  it("allows an existing exact minute to be selected again and closes on keyboard confirmation", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Existing" value="10:37" onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Choose existing" }));
    await user.tab(); await user.keyboard("{Enter}{Enter}");
    expect(change.mock.calls).toEqual([["10:37"]]);
    expect(screen.getByRole("button", { name: "Choose existing" })).toHaveFocus();
  });
  it("disables both dropdowns when native second bounds allow no whole-minute time", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<TimeField label="Seconds only" min="09:00:30" max="09:00:59" step={1} onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Choose seconds only" }));
    expect(screen.getByRole("combobox", { name: "Hours" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Minutes" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("No times match the allowed interval.");
    expect(change).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Choose seconds only" })).toHaveFocus();
  });
  it("preserves required and bounds validity and disables the picker for read-only time", () => {
    const { rerender } = render(<TimeField label="Call time" min="09:00" max="18:00" required />);
    const input = screen.getByLabelText("Call time") as HTMLInputElement;
    expect(input.checkValidity()).toBe(false);
    fireEvent.change(input, { target: { value: "08:30" } });
    expect(input.checkValidity()).toBe(false);
    fireEvent.change(input, { target: { value: "09:30" } });
    expect(input.checkValidity()).toBe(true);
    rerender(<TimeField label="Call time" value="10:30" readOnly />);
    expect(screen.getByRole("button", { name: "Choose call time" })).toBeDisabled();
  });
  it("uses 24-hour text, preserves form name/step and rejects malformed time on submission", async () => {
    const user = userEvent.setup(); const submit = vi.fn();
    const { container } = render(<form onSubmit={submit}><TimeField label="Call" name="call" min="09:00" max="18:00" step={1800} required /><button>Save</button></form>);
    const input = screen.getByLabelText("Call");
    await user.type(input, "10:15"); await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).not.toHaveBeenCalled(); expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription("Choose a time that matches the allowed interval.");
    await user.clear(input); await user.type(input, "25:00"); await user.tab();
    expect(input).toHaveAccessibleDescription("Enter a valid 24-hour time as HH:mm.");
    await user.clear(input); await user.type(input, "13:30"); await user.tab();
    expect(input).toHaveValue("13:30");
    expect(new FormData(container.querySelector("form")!).get("call")).toBe("13:30");
    expect(container.querySelector<HTMLInputElement>('input[type="time"]')!.checkValidity()).toBe(true);
  });

  it("allows empty optional time but blocks partial text without submitting the last valid time", async () => {
    const user = userEvent.setup(); const submit = vi.fn();
    const { container } = render(<form onSubmit={(event) => { event.preventDefault(); submit(); }}><TimeField label="Optional time" name="time" optional /><button>Save</button></form>);
    await user.click(screen.getByRole("button", { name: "Save" })); expect(submit).toHaveBeenCalledTimes(1);
    const input = screen.getByLabelText("Optional time (optional)");
    await user.type(input, "13:30"); await user.clear(input); await user.type(input, "13:");
    await user.click(screen.getByRole("button", { name: "Save" })); expect(submit).toHaveBeenCalledTimes(1); expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription("Enter a valid 24-hour time as HH:mm.");
    expect(new FormData(container.querySelector("form")!).get("time")).toBe("");
  });

  it("clears the controlled civil value when an exact time becomes invalid, preserving the editing draft", async () => {
    const user = userEvent.setup();
    function Harness() { const [time, setTime] = useState("10:30"); return <><TimeField label="Time" value={time} onValueChange={setTime} /><output aria-label="Civil time">{time || "empty"}</output></>; }
    render(<Harness />); const input = screen.getByLabelText("Time");
    await user.click(input); (input as HTMLInputElement).setSelectionRange(0, 5); await user.keyboard("25:00");
    expect(input).toHaveValue("25:00"); expect(screen.getByLabelText("Civil time")).toHaveTextContent("empty");
    (input as HTMLInputElement).setSelectionRange(0, 5); await user.keyboard("13:45");
    expect(input).toHaveValue("13:45"); expect(screen.getByLabelText("Civil time")).toHaveTextContent("13:45");
  });

});
