import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DateRangeField } from "./DateRangeField";
import type { DateRangeValue } from "./DateRangeField";
import { Modal } from "../../overlays/Modal/Modal";

describe("DateRangeField", () => {
  function Harness({ initial = {}, required = false }: { initial?: DateRangeValue; required?: boolean }) {
    const [value, setValue] = useState(initial);
    return <DateRangeField label="Stay dates" value={value} onValueChange={setValue} hint="Check-in to check-out" required={required} />;
  }
  it("selects a range inside Modal, returns focus and closes the calendar before its parent on Escape", async () => {
    const user = userEvent.setup(); const submit = vi.fn();
    function ModalHarness() {
      const [open, setOpen] = useState(false);
      const [value, setValue] = useState<DateRangeValue>({ from: "2026-12-18", to: "2026-12-20" });
      return <>
        <button type="button" onClick={() => setOpen(true)}>Edit trip</button>
        <Modal open={open} onOpenChange={setOpen} title="Edit trip dates" onSubmit={() => submit(value)} footer={<button type="submit">Save dates</button>}>
          <DateRangeField label="Travel dates" value={value} onValueChange={setValue} />
        </Modal>
      </>;
    }
    render(<ModalHarness />);
    const opener = screen.getByRole("button", { name: "Edit trip" });
    await user.click(opener);
    const trigger = screen.getByRole("button", { name: "Travel dates" });
    await user.click(trigger);
    expect(screen.getByRole("gridcell", { name: /18 December.*start date/ })).toHaveFocus();
    screen.getByRole("gridcell", { name: /22 December/ }).focus();
    await user.keyboard("{Enter}{ArrowRight}{Enter}");
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("22–23 Dec 2026");
    expect(trigger).toHaveFocus();
    expect(screen.getByRole("dialog", { name: "Edit trip dates" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save dates" }));
    expect(submit).toHaveBeenCalledWith({ from: "2026-12-22", to: "2026-12-23" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Edit trip dates" })).toBeInTheDocument();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
  it("keeps the compact toolbar summary accessible and keyboard-selectable in one calendar", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<DateRangeField label="Travel window" variant="compact" value={{ from: "2026-12-12", to: "2026-12-15" }} onValueChange={change} />);
    const trigger = screen.getByRole("button", { name: "Travel window" });
    expect(trigger).toHaveTextContent("12–15 Dec");
    trigger.focus(); await user.keyboard("{Enter}");
    expect(screen.getAllByRole("grid")).toHaveLength(1);
    expect(screen.getByRole("gridcell", { name: /12 December.*start date/ })).toHaveFocus();
    screen.getByRole("gridcell", { name: /18 December/ }).focus(); await user.keyboard("{Enter}");
    expect(change).toHaveBeenCalledWith({ from: "2026-12-18" });
  });
  it("announces reversed range errors on the visible trigger", () => {
    render(<Harness initial={{ from: "2026-12-20", to: "2026-12-18" }} />);
    expect(screen.getByRole("button", { name: "Stay dates" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Stay dates" })).toHaveAccessibleDescription("End date must be on or after the start date.");
  });
  it("uses one calendar for start and end, then closes and displays the range", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ from: "2026-12-18", to: "2026-12-20" }} />);
    const trigger = screen.getByRole("button", { name: "Stay dates" });
    await user.click(trigger);
    expect(screen.getAllByRole("grid")).toHaveLength(1);
    await user.click(screen.getByRole("gridcell", { name: /22 December/ }));
    expect(screen.getByText("Choose end date")).toBeInTheDocument();
    expect(screen.getByRole("grid")).toBeInTheDocument();
    await user.click(screen.getByRole("gridcell", { name: /25 December/ }));
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("22–25 Dec 2026");
    await user.click(trigger);
    expect(screen.getByRole("gridcell", { name: /23 December/ })).toHaveAttribute("data-in-range", "true");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(trigger).toHaveTextContent("Start date → End date");
  });
  it("supports keyboard selection across months in the same calendar", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ from: "2026-12-31" }} />);
    await user.click(screen.getByRole("button", { name: "Stay dates" }));
    screen.getByRole("gridcell", { name: /31 December/ }).focus();
    await user.keyboard("{ArrowRight}{Enter}");
    expect(screen.getByRole("button", { name: "Stay dates" })).toHaveTextContent("31 Dec 2026 – 1 Jan 2027");
  });
  it("retains native required form validation and sends focus to the visible field", () => {
    const { container } = render(<form><Harness required /><button type="submit">Save</button></form>);
    const native = container.querySelector<HTMLInputElement>('input[type="date"]')!;
    expect(native.checkValidity()).toBe(false);
    fireEvent.invalid(native);
    expect(screen.getByRole("button", { name: "Stay dates" })).toHaveFocus();
    expect(screen.getByText("Choose a start and end date.")).toBeInTheDocument();
  });
  it("blocks an empty required form submission and reports the missing range", async () => {
    const user = userEvent.setup(); const submit = vi.fn();
    render(<form onSubmit={submit}><Harness required /><button type="submit">Save</button></form>);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Stay dates" })).toHaveAccessibleDescription("Choose a start and end date.");
  });
  it("reports bounded invalid values instead of silently blocking submission", async () => {
    const user = userEvent.setup(); const submit = vi.fn();
    render(<form onSubmit={submit}><DateRangeField label="Stay dates" value={{ from: "2026-12-01", to: "2026-12-10" }} min="2026-12-05" max="2026-12-08" onValueChange={() => {}} /><button type="submit">Save</button></form>);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Stay dates" })).toHaveAccessibleDescription("Choose dates on or after 5 Dec 2026.");
  });

  it("opens on the start month and marks both completed endpoints as selected and named", async () => {
    const user = userEvent.setup(); render(<Harness initial={{ from: "2026-10-01", to: "2027-03-31" }} />);
    await user.click(screen.getByRole("button", { name: "Stay dates" }));
    expect(screen.getByText("Oct 2026")).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: /1 October.*start date/ })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByRole("gridcell", { name: /31 March.*end date/ })).toHaveAttribute("aria-selected", "true");
  });
  it("defaults to selected bounded presets with keyboard activation in one calendar", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<DateRangeField label="Period" value={{ from: "2026-12-12", to: "2026-12-15" }} onValueChange={change} max="2026-12-20" />);
    await user.click(screen.getByRole("button", { name: "Period" }));
    expect(screen.getAllByRole("grid")).toHaveLength(1);
    screen.getByRole("button", { name: "1 week" }).focus(); await user.keyboard("{Enter}");
    expect(change).toHaveBeenCalledWith({ from: "2026-12-12", to: "2026-12-19" });
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });
  it("keeps an inline calendar visible and routes both endpoint triggers to a single calendar", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    const { rerender } = render(<DateRangeField label="Stay" variant="inline" value={{ from: "2026-12-12", to: "2026-12-15" }} onValueChange={change} />);
    expect(screen.getAllByRole("grid")).toHaveLength(1); expect(screen.getByText("3 nights")).toBeInTheDocument();
    rerender(<DateRangeField label="Stay" variant="endpoints" value={{ from: "2026-12-12", to: "2026-12-15" }} onValueChange={change} />);
    await user.click(screen.getByRole("button", { name: "Stay: End date" }));
    expect(screen.getByText("Choose end date")).toBeInTheDocument(); expect(screen.getAllByRole("grid")).toHaveLength(1);
    await user.click(screen.getByRole("gridcell", { name: /18 December/ }));
    expect(change).toHaveBeenCalledWith({ from: "2026-12-12", to: "2026-12-18" });
    expect(screen.getByRole("button", { name: "Stay: End date" })).toHaveFocus();
  });

  it("disables presets whose complete range exceeds the bounds", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<DateRangeField label="Period" variant="presets" value={{ from: "2026-12-12" }} onValueChange={change} max="2026-12-13" />);
    await user.click(screen.getByRole("button", { name: "Period" }));
    expect(screen.getByRole("button", { name: "Weekend" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "1 week" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "1 week" })); expect(change).not.toHaveBeenCalled();
  });

});
