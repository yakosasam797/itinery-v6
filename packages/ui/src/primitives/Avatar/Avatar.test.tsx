import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar, getInitials } from "./Avatar";

describe("Avatar", () => {
  it("supports compact chip photos and keeps the existing default size", () => {
    const { container, rerender } = render(<Avatar name="Priya Nair" size="chip" src="/assets/priya.webp" />);
    expect(screen.getByRole("img", { name: "Priya Nair" })).toHaveClass("pt-avatar--chip", "pt-avatar--rounded");
    fireEvent.error(container.querySelector("img")!);
    expect(screen.getByRole("img", { name: "Priya Nair" })).toHaveTextContent("PN");
    rerender(<Avatar name="Priya Nair" />);
    expect(screen.getByRole("img", { name: "Priya Nair" })).toHaveClass("pt-avatar--sm");
  });
  it("derives initials from first and last words", () => {
    expect(getInitials("Asha Rao Menon")).toBe("AM");
    expect(getInitials("  priya  ")).toBe("P");
    expect(getInitials("")).toBe("?");
    render(<Avatar name="Rahul Verma" />);
    const avatar = screen.getByRole("img", { name: "Rahul Verma" });
    expect(avatar).toHaveTextContent("RV");
    expect(avatar).toHaveClass("pt-avatar--sm", "pt-avatar--person", "pt-avatar--rounded");
  });

  it("falls back to initials when the image fails to load", () => {
    const { container } = render(<Avatar name="Neha Kapoor" src="https://example.test/broken.jpg" />);
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "Neha Kapoor" })).toHaveTextContent("NK");
  });

  it("renders the unassigned slot for name={null}", () => {
    render(<Avatar name={null} size="xs" unassignedLabel="No owner" />);
    const slot = screen.getByRole("img", { name: "No owner" });
    expect(slot).toHaveClass("pt-avatar--unassigned", "pt-avatar--rounded");
    expect(slot).toHaveTextContent("");
  });
});
