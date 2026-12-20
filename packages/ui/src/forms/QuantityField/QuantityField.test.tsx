import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { QuantityField } from "./QuantityField";

function Controlled({ initial = 2, onChange = () => {} }: { initial?: number; onChange?: (v: number) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <QuantityField
      label="Adults"
      unit={{ one: "adult", other: "adults" }}
      min={1}
      max={9}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe("QuantityField", () => {
  it("is a spinbutton named by its label with a spoken value", () => {
    render(<Controlled />);
    const input = screen.getByRole("spinbutton", { name: "Adults" });
    expect(input).toHaveValue("2");
    expect(input).toHaveAttribute("aria-valuenow", "2");
    expect(input).toHaveAttribute("aria-valuemin", "1");
    expect(input).toHaveAttribute("aria-valuemax", "9");
    expect(input).toHaveAttribute("aria-valuetext", "2 adults");
  });

  it("steps with the buttons and disables them at the bounds", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled initial={1} onChange={onChange} />);
    const fewer = screen.getByRole("button", { name: "Fewer adults" });
    expect(fewer).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "More adults" }));
    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(fewer).toBeEnabled();
  });

  it("supports arrow, Home and End keys", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const input = screen.getByRole("spinbutton", { name: "Adults" });
    await user.click(input);
    await user.keyboard("{ArrowUp}");
    expect(input).toHaveValue("3");
    await user.keyboard("{End}");
    expect(input).toHaveValue("9");
    await user.keyboard("{Home}");
    expect(input).toHaveValue("1");
  });

  it("clamps typed values and keeps the minimum when cleared", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const input = screen.getByRole("spinbutton", { name: "Adults" });
    await user.clear(input);
    await user.tab();
    expect(input).toHaveValue("1");
    await user.clear(input);
    await user.type(input, "40");
    await user.tab();
    expect(input).toHaveValue("9");
  });

  it("shows an error and marks the input invalid", () => {
    render(<QuantityField label="Nights" value={0} onValueChange={() => {}} error="Add at least one night" />);
    const input = screen.getByRole("spinbutton", { name: "Nights" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Add at least one night")).toBeInTheDocument();
  });
});
