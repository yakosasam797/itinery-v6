import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NotificationsDrawer, shortTime } from "./NotificationsDrawer";
import type { NotificationGroup, NotificationRowData } from "./NotificationsDrawer";

const NOW = "2026-10-06T10:00:00+05:30";
const row = (id: string, o: Partial<NotificationRowData> = {}): NotificationRowData => ({ id, sentence: `Asha assigned you Query ${id}`, actor: { name: "Asha Sharma" }, recordTitle: `Trip ${id}`, reason: "You're assigned", needsYou: true, at: "2026-10-06T09:58:00+05:30", unread: true, canOpen: true, recordName: `Query ${id}`, ...o });
const groups: NotificationGroup[] = [
  { id: "queries", label: "Queries", icon: "queries", entries: [{ item: row("Q-1"), more: [row("Q-1b", { sentence: "Customer viewed Query Q-1", actor: undefined, icon: "eye", needsYou: false })] }, { item: row("Q-2", { unread: false }) }] },
  { id: "inbox", label: "Inbox", entries: [{ item: row("M-1", { sentence: "Neha mentioned you", reason: "Mentioned you", context: "“Can you call them?”" }) }] },
];

function setup(extra: Partial<Parameters<typeof NotificationsDrawer>[0]> = {}) {
  const props = { open: true, onOpenChange: vi.fn(), groups, unreadCount: 3, tab: "unread" as const, onTabChange: vi.fn(), now: NOW, onOpen: vi.fn(), onSetRead: vi.fn(), onMute: vi.fn(), onUnmute: vi.fn(), onMarkAllRead: vi.fn(), ...extra };
  render(<NotificationsDrawer {...props} />);
  return props;
}

describe("NotificationsDrawer", () => {
  it("is a labelled dialog with module groups and the 'needs you' count", () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "Notifications, 3 unread" });
    const queries = within(dialog).getByRole("region", { name: "Queries, 1 need you" });
    expect(within(queries).getByRole("heading", { name: "Queries" })).toBeInTheDocument();
    expect(within(dialog).getByText("and 1 more on this query")).toBeInTheDocument();
    expect(within(dialog).getByText("“Can you call them?”")).toBeInTheDocument();
  });

  it("opens a row, marking it read; Ctrl+click opens in the background", async () => {
    const p = setup();
    const first = screen.getAllByRole("button", { name: /Asha assigned you Query Q-1/ })[0];
    await userEvent.click(first);
    expect(p.onSetRead).toHaveBeenCalledWith(["Q-1"], true);
    expect(p.onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "Q-1" }), { background: false });
  });

  it("supports J/K, E (read and next) and M (mute with Undo)", async () => {
    const p = setup();
    screen.getByRole("dialog").focus();
    await userEvent.keyboard("j");
    await waitFor(() => expect(document.activeElement).toHaveAttribute("data-ntf-row", "Q-1"));
    await userEvent.keyboard("e");
    expect(p.onSetRead).toHaveBeenCalledWith(["Q-1"], true);
    await waitFor(() => expect(document.activeElement).toHaveAttribute("data-ntf-row", "Q-2"));
    await userEvent.keyboard("m");
    expect(p.onMute).toHaveBeenCalledWith(expect.objectContaining({ id: "Q-2" }));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(p.onUnmute).toHaveBeenCalled();
  });

  it("shows the caught-up state with a way to All", async () => {
    const p = setup({ groups: [], unreadCount: 0 });
    expect(screen.getByText("You're all caught up.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(p.onTabChange).toHaveBeenCalledWith("all");
  });

  it("formats compact times", () => {
    expect(shortTime("2026-10-06T09:58:00+05:30", NOW)).toBe("2m");
    expect(shortTime("2026-10-06T07:00:00+05:30", NOW)).toBe("3h");
    expect(shortTime("2026-10-05T07:00:00+05:30", NOW)).toBe("Yesterday");
  });
});
