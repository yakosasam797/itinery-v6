import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Money } from "../Money/Money";
import { KpiStrip } from "./KpiStrip";

describe("KpiStrip", () => {
  it("renders a named list of tiles with formatted numbers and monochrome icons", () => {
    render(
      <KpiStrip
        label="Business now"
        items={[
          { id: "risk", label: "At-risk bookings", value: 1240, icon: "alert-triangle", tone: "danger", href: "/bookings?risk=true" },
          { id: "value", label: "Booking value", value: <Money value={4200000} notation="compact" />, icon: "bookings", href: "/bookings" },
        ]}
      />,
    );
    const list = screen.getByRole("list", { name: "Business now" });
    expect(list.querySelectorAll("li")).toHaveLength(2);
    expect(screen.getByText("1,240")).toHaveClass("pt-kpi-strip__value", "pt-kpi-strip__value--mono");
    expect(list.querySelector(".pt-kpi-strip__icon[data-tone]")).toBeNull();
    expect(list.closest(".pt-kpi-strip")).toHaveClass("pt-kpi-strip--cols-2");
  });

  it("makes the whole tile a button with onSelect and a link with href", () => {
    const onSelect = vi.fn();
    render(
      <KpiStrip
        label="Today"
        items={[
          { id: "q", label: "Queries needing action", value: 12, onSelect },
          { id: "b", label: "Departing this week", value: 4, href: "/bookings?departing=week" },
          { id: "c", label: "All customers", value: 3, href: "/customers" },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Queries needing action/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: /Departing this week/ })).toHaveAttribute("href", "/bookings?departing=week");
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("keeps the Now badge on the label row and hint outside the tile without a chart slot", () => {
    render(<KpiStrip label="Money" items={[{ id: "o", label: "Overdue from customers", value: 3, now: true, hint: "3 balances past due", href: "/finance?overdue=true" }]} />);
    expect(screen.getByText("Now")).toHaveClass("pt-kpi-strip__now");
    expect(screen.getByText("3 balances past due")).toBeInTheDocument();
    expect(screen.queryByTestId("spark")).not.toBeInTheDocument();
  });

  it("renders skeleton tiles while loading", () => {
    render(<KpiStrip label="Loading" items={[]} loading loadingCount={3} />);
    const list = screen.getByRole("list", { name: "Loading" });
    expect(list).toHaveAttribute("aria-busy", "true");
    expect(list.querySelectorAll("li")).toHaveLength(3);
  });
  it("keeps the optional hint in an accessible description and focus tooltip, outside the two visible text rows", async () => {
    const user = userEvent.setup();
    render(<KpiStrip items={[{ label: "Overdue from customers", value: 3, hint: "3 balances past due", href: "/finance?overdue=true" }]} />);
    const link = screen.getByRole("link", { name: "Overdue from customers 3" });
    expect(link).toHaveAccessibleDescription("3 balances past due");
    expect(link.querySelector(".pt-kpi-strip__content")!.children).toHaveLength(2);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.tab();
    expect(link).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("3 balances past due");
    expect(link).toHaveAttribute("href", "/finance?overdue=true");
  });
  it("preserves keyboard activation, full monetary values and masked values", async () => {
    const user = userEvent.setup(); const select = vi.fn();
    render(<KpiStrip items={[{ label: "Booking value", value: <Money value={123456789} />, icon: "wallet", onSelect: select }, { label: "Private balance", value: <Money value={184500} masked />, href: "/finance" }]} />);
    const value = screen.getByRole("button", { name: /Booking value/ }).querySelector(".pt-kpi-strip__value")!;
    expect(value).toHaveTextContent("₹12,34,56,789");
    const masked = screen.getByRole("link", { name: /Private balance/ });
    expect(masked).not.toHaveTextContent("1,84,500");
    await user.tab(); await user.keyboard("{Enter}");
    expect(select).toHaveBeenCalledTimes(1);
  });

});
