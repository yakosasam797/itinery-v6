import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "../SegmentedControl/SegmentedControl";

describe("SegmentedControl", () => {
  it("selects with click and arrow keys", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <SegmentedControl
        aria-label="View"
        value="list"
        onValueChange={onValueChange}
        options={[
          { value: "list", label: "List", icon: "list", count: 12 },
          { value: "grid", label: "Grid", icon: "layout-grid" },
        ]}
      />,
    );
    const list = screen.getByRole("radio", { name: /List/ });
    expect(list).toHaveAttribute("aria-checked", "true");
    list.focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).toHaveBeenCalledWith("grid");
  });

  it("can be named by a visible label with aria-labelledby instead of aria-label", () => {
    const options = [
      { value: "twin", label: "Twin" },
      { value: "double", label: "Double" },
    ];
    render(
      <>
        <span id="sharing-label">Room sharing</span>
        <SegmentedControl aria-labelledby="sharing-label" options={options} value="twin" onValueChange={() => {}} />
      </>,
    );
    expect(screen.getByRole("radiogroup", { name: "Room sharing" })).not.toHaveAttribute("aria-label");
    // @ts-expect-error — aria-label or aria-labelledby is required
    const unnamed = <SegmentedControl options={options} value="twin" onValueChange={() => {}} />;
    expect(unnamed).toBeTruthy();
  });
});
