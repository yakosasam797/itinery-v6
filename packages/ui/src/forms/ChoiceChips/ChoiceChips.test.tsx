import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ChoiceChips } from "../ChoiceChips/ChoiceChips";

describe("ChoiceChips", () => {
  const options = [
    { value: "accommodation", label: "Accommodation" },
    { value: "transport", label: "Transport" },
    { value: "flight", label: "Flights" },
  ];

  it("toggles pressed chips in multiple mode", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState<string[]>(["transport"]);
      return <ChoiceChips aria-label="Service categories" options={options} value={value} onValueChange={setValue} />;
    }
    render(<Harness />);
    expect(screen.getByRole("group", { name: "Service categories" })).toBeInTheDocument();
    const accommodation = screen.getByRole("button", { name: "Accommodation" });
    const transport = screen.getByRole("button", { name: "Transport" });
    expect(transport).toHaveAttribute("aria-pressed", "true");
    await user.click(accommodation);
    expect(accommodation).toHaveAttribute("aria-pressed", "true");
    await user.click(transport);
    expect(transport).toHaveAttribute("aria-pressed", "false");
  });

  it("behaves as a radiogroup in single mode with arrow keys", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState<string[]>(["accommodation"]);
      return <ChoiceChips aria-label="Trip type" multiple={false} options={options} value={value} onValueChange={setValue} />;
    }
    render(<Harness />);
    const radios = screen.getAllByRole("radio");
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveAttribute("tabindex", "-1");
    radios[0].focus();
    await user.keyboard("{ArrowRight}");
    expect(radios[1]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveFocus();
    await user.click(radios[1]);
    expect(radios[1]).toHaveAttribute("aria-checked", "true");
  });

  it("can be named by a visible label with aria-labelledby instead of aria-label", () => {
    render(
      <>
        <span id="svc-label">Services supplied</span>
        <ChoiceChips aria-labelledby="svc-label" options={options} value={[]} onValueChange={() => {}} />
      </>,
    );
    const group = screen.getByRole("group", { name: "Services supplied" });
    expect(group).toHaveAttribute("aria-labelledby", "svc-label");
    expect(group).not.toHaveAttribute("aria-label");
  });

  it("requires a name at the type level", () => {
    // @ts-expect-error — aria-label or aria-labelledby is required
    const unnamed = <ChoiceChips options={options} value={[]} onValueChange={() => {}} />;
    // Both stay allowed (existing call sites pass both; aria-labelledby wins).
    const both = <ChoiceChips aria-label="Services" aria-labelledby="svc-label" options={options} value={[]} onValueChange={() => {}} />;
    expect(unnamed).toBeTruthy();
    expect(both).toBeTruthy();
  });
});
