import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreditsMeter } from "./CreditsMeter";

describe("CreditsMeter", () => {
  it("shows percentage and a named plus upgrade action", () => {
    const onUpgrade = vi.fn();
    render(<CreditsMeter used={720} total={1000} onUpgrade={onUpgrade} />);
    expect(screen.getByText("Credits 72%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name:"Upgrade credits"}));
    expect(onUpgrade).toHaveBeenCalledOnce();
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "72");
  });
  it("clamps over-limit and empty-plan values", () => {
    const {rerender} = render(<CreditsMeter used={1240} total={1000} />);
    expect(screen.getByText("Credits 100%")).toBeInTheDocument();
    rerender(<CreditsMeter used={10} total={0} />);
    expect(screen.getByText("Credits 0%")).toBeInTheDocument();
  });

  it("omits upgrade for viewers without the action and announces the underlying usage", () => {
    render(<CreditsMeter used={720} total={1000} />);
    expect(screen.queryByRole("button", { name: "Upgrade credits" })).not.toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Credits used" })).toHaveAttribute("aria-valuetext", "720 of 1,000 credits used");
  });

  it("keeps collapsed credit usage keyboard reachable without exposing an upgrade action", () => {
    render(<CreditsMeter used={720} total={1000} collapsed onUpgrade={vi.fn()} />);
    const usage = screen.getByRole("img", { name: "720 of 1,000 credits used" });
    expect(usage).toHaveAttribute("tabindex", "0");
    usage.focus();
    expect(usage).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Upgrade credits" })).not.toBeInTheDocument();
  });
});
