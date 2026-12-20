import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MoneyField, parseMoneyInput, sanitizeMoneyInput } from "../MoneyField/MoneyField";

describe("MoneyField", () => {
  it("sanitizes and parses input", () => {
    expect(sanitizeMoneyInput("12,34,567.891")).toBe("1234567.89");
    expect(sanitizeMoneyInput("1.2.3")).toBe("1.23");
    expect(sanitizeMoneyInput("abc-5")).toBe("5");
    expect(sanitizeMoneyInput("99.5", 0)).toBe("995");
    expect(parseMoneyInput("")).toBeNull();
    expect(parseMoneyInput(".")).toBeNull();
    expect(parseMoneyInput("2,50,000.5")).toBe(250000.5);
  });

  it("groups while typing and preserves grouping through blur and focus", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    function Harness() {
      const [value, setValue] = useState<number | null>(null);
      return (
        <MoneyField
          label="Contract value"
          value={value}
          onValueChange={(v) => {
            setValue(v);
            spy(v);
          }}
        />
      );
    }
    render(<Harness />);
    expect(screen.getByText("₹")).toBeInTheDocument();
    const input = screen.getByLabelText("Contract value");
    await user.click(input);
    await user.keyboard("1234567.891x");
    expect(input).toHaveValue("12,34,567.89");
    expect(spy).toHaveBeenLastCalledWith(1234567.89);
    await user.tab();
    expect(input).toHaveValue("12,34,567.89");
    await user.click(input);
    expect(input).toHaveValue("12,34,567.89");
    await user.clear(input);
    expect(spy).toHaveBeenLastCalledWith(null);
  });
  it("keeps the caret by digit when editing in the middle and crosses grouping on delete", async () => {
    const user = userEvent.setup();
    function Harness() { const [value, setValue] = useState<number | null>(1234567); return <MoneyField label="Amount" value={value} onValueChange={setValue} />; }
    render(<Harness />);
    const input = screen.getByLabelText("Amount") as HTMLInputElement;
    await user.click(input);
    input.setSelectionRange(5, 5);
    await user.keyboard("9");
    expect(input).toHaveValue("1,23,49,567");
    expect(input.selectionStart).toBe(7);
    input.setSelectionRange(8, 8);
    await user.keyboard("{Backspace}");
    expect(input).toHaveValue("12,34,567");
    expect(input.selectionStart).toBe(5);
  });
  it("keeps trailing points and fractional zeroes while typing", async () => {
    const user = userEvent.setup();
    function Harness() { const [value, setValue] = useState<number | null>(null); return <MoneyField label="Amount" value={value} onValueChange={setValue} />; }
    render(<Harness />);
    const input = screen.getByLabelText("Amount");
    await user.type(input, "1234.00");
    expect(input).toHaveValue("1,234.00");
  });

});
