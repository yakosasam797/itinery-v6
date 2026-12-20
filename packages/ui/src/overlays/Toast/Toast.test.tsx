import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "./Toaster";
import { getToasts, resetToasts, toast } from "./store";

afterEach(() => {
  act(() => resetToasts());
});

describe("toast / Toaster", () => {
  it("shows a toast raised with toast() in the Toaster", async () => {
    render(<Toaster />);
    act(() => toast({ title: "Vendor saved", description: "Trailmakers Experiences is now active.", tone: "success" }));

    const region = screen.getByRole("region");
    expect(await within(region).findByText("Vendor saved")).toBeInTheDocument();
    expect(within(region).getByText("Trailmakers Experiences is now active.")).toBeInTheDocument();
    expect(region.querySelector('[data-tone="success"]')).not.toBeNull();
  });

  it("defaults to the info tone and queues toasts raised before mount", async () => {
    act(() => toast({ title: "Import started" }));
    render(<Toaster />);
    const region = screen.getByRole("region");
    expect(await within(region).findByText("Import started")).toBeInTheDocument();
    expect(region.querySelector('[data-tone="info"]')).not.toBeNull();
  });

  it("runs the action and dismisses from the close button", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    render(<Toaster />);
    act(() => toast({ title: "Vendor archived", action: { label: "Undo", onClick: onUndo } }));

    const region = screen.getByRole("region");
    await user.click(await within(region).findByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);

    act(() => toast({ title: "Rate card published" }));
    const dismiss = await within(region).findAllByRole("button", { name: "Dismiss" });
    await user.click(dismiss[dismiss.length - 1]);
    await vi.waitFor(() => expect(getToasts().some((t) => t.title === "Rate card published")).toBe(false));
  });
});
