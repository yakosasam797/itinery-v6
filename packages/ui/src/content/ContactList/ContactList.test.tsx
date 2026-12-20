import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ContactList } from "./ContactList";

const contacts = [
  { id: "1", name: "Maya Joseph", role: "Reservations", email: "maya@trailmakers.in" },
  { id: "2", name: "Nikhil Thomas", role: "Partnerships", phone: "+91 98470 12345", email: "nikhil@trailmakers.in", whatsapp: "+91 98470 12345", primary: true },
  { id: "3", name: "Anu Varghese", role: "Accounts", phone: "+91 98950 22110" },
];

describe("ContactList", () => {
  it("puts the primary contact first and builds tel / mailto / wa.me links", () => {
    render(<ContactList contacts={contacts} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Nikhil Thomas");
    expect(items[0]).toHaveTextContent("Primary");
    expect(screen.getByRole("link", { name: "Call Nikhil Thomas" })).toHaveAttribute("href", "tel:+919847012345");
    expect(screen.getByRole("link", { name: "Email Nikhil Thomas" })).toHaveAttribute("href", "mailto:nikhil@trailmakers.in");
    const whatsapp = screen.getByRole("link", { name: "WhatsApp Nikhil Thomas" });
    expect(whatsapp).toHaveAttribute("href", "https://wa.me/919847012345");
    expect(whatsapp).toHaveAttribute("target", "_blank");
  });

  it("limits to max and expands in place", async () => {
    render(<ContactList contacts={contacts} max={2} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    const toggle = screen.getByRole("button", { name: "View all 3 contacts" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Show fewer contacts" })).toHaveAttribute("aria-expanded", "true");
  });

  it("delegates View all to onViewAll when given", async () => {
    const onViewAll = vi.fn();
    render(<ContactList contacts={contacts} max={1} onViewAll={onViewAll} />);
    await userEvent.click(screen.getByRole("button", { name: "View all 3 contacts" }));
    expect(onViewAll).toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });
});
