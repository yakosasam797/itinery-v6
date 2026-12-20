import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { describeKanbanSignal, KanbanSignal } from "./KanbanSignal";

const numeric = (value: string) => value.split("-").reverse().join("/");
const today = "2026-10-09";

describe("KanbanSignal absolute date formatting", () => {
  it.each([
    ["2026-10-08", "danger", "Overdue 1d", "Follow up 08/10/2026, overdue by 1 day"],
    [today, "warning", "Follow up today", "Follow up 09/10/2026 (today)"],
    ["2026-10-10", "warning", "Follow up tomorrow", "Follow up 10/10/2026 (tomorrow)"],
    ["2026-10-12", "neutral", "Follow up 12/10/2026", "Follow up 12/10/2026"],
  ])("formats %s without changing chronology", (date, tone, text, full) => {
    expect(describeKanbanSignal({ kind: "due", date, today, label: "Follow up", formatDate: numeric })).toEqual({ tone, text, full });
  });

  it("preserves the actual overdue card capsule and accessible numeric tooltip", async () => {
    const user = userEvent.setup();
    const { container } = render(<KanbanSignal kind="due" appearance="card" date="2026-10-08" today={today} label="Follow up" formatDate={numeric} />);
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Follow up 08/10/2026, overdue by 1 day")).toBeInTheDocument();
    expect(container.querySelector(".pt-kanban-signal--card")).toHaveAttribute("data-kind", "due");
    expect(container.querySelector(".pt-kanban-signal--card")).toHaveAttribute("data-overdue", "true");
    await user.hover(container.querySelector(".pt-kanban-signal--card")!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Follow up 08/10/2026, overdue by 1 day");
  });

  it("selects full and short formatter styles and retains the default and throwing-formatter fallback", () => {
    const calls: string[] = [];
    const props = { kind: "due" as const, date: "2026-10-12", today, compact: true };
    const normal = describeKanbanSignal(props);
    expect(normal.text).toBe("12 Oct");
    expect(describeKanbanSignal({ ...props, formatDate: (value, style) => { calls.push(style); return numeric(value); } }).text).toBe("12/10/2026");
    expect(calls).toEqual(["date", "dayMonth"]);
    expect(describeKanbanSignal({ ...props, formatDate: () => { throw new Error("Unavailable locale"); } })).toEqual(normal);
    expect(() => describeKanbanSignal({ ...props, date: "invalid", formatDate: numeric })).toThrow();
  });
});
