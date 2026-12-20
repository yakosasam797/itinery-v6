import { render, screen } from "@testing-library/react";
import { STATUS_DOMAINS, STATUS_MAP, normalizeStatusKey, statusMeta } from "./status";
import { StatusBadge } from "./StatusBadge/StatusBadge";

describe("statusMeta", () => {
  it("returns the canonical label and tone", () => {
    expect(statusMeta("booking", "on-trip")).toEqual({ label: "On trip", tone: "info" });
    expect(statusMeta("payment", "part-paid")).toEqual({ label: "Part paid", tone: "warning" });
    expect(statusMeta("vendor", "active")).toEqual({ label: "Active", tone: "success" });
    expect(statusMeta("rateCard", "expired")).toEqual({ label: "Expired", tone: "danger" });
  });

  it("covers payment due, invoice partially paid and the member domain", () => {
    expect(statusMeta("payment", "due")).toEqual({ label: "Due", tone: "info" });
    expect(statusMeta("invoice", "partially-paid")).toEqual({ label: "Partially paid", tone: "warning" });
    expect(statusMeta("invoice", "Partially paid").label).toBe("Partially paid");
    expect(STATUS_DOMAINS).toContain("member");
    expect(statusMeta("member", "active")).toEqual({ label: "Active", tone: "success" });
    expect(statusMeta("member", "invited")).toEqual({ label: "Invited", tone: "info" });
    expect(statusMeta("member", "deactivated")).toEqual({ label: "Deactivated", tone: "neutral" });
    expect(statusMeta("member", "suspended")).toEqual({ label: "Suspended", tone: "danger" });
  });

  it("covers the proposal domain (experimental)", () => {
    expect(STATUS_DOMAINS).toContain("proposal");
    expect(statusMeta("proposal", "accepted")).toEqual({ label: "Accepted", tone: "success" });
    expect(statusMeta("proposal", "sent")).toEqual({ label: "Sent", tone: "info" });
    expect(statusMeta("proposal", "expired")).toEqual({ label: "Expired", tone: "neutral" });
  });

  it("normalises casing, spaces, underscores and camelCase", () => {
    expect(normalizeStatusKey("On trip")).toBe("on-trip");
    expect(normalizeStatusKey("PART_PAID")).toBe("part-paid");
    expect(normalizeStatusKey("inProgress")).toBe("in-progress");
    expect(statusMeta("task", "In Progress")).toEqual({ label: "In progress", tone: "warning" });
    expect(statusMeta("payment", "TO_COLLECT").label).toBe("To collect");
  });

  it("falls back to a sentence-cased label with the neutral tone", () => {
    expect(statusMeta("vendor", "awaiting_kyc")).toEqual({ label: "Awaiting kyc", tone: "neutral" });
    expect(statusMeta("booking", "Re-Quoted")).toEqual({ label: "Re quoted", tone: "neutral" });
    expect(statusMeta("query", "   ")).toEqual({ label: "Unknown", tone: "neutral" });
  });

  it("uses kebab-case keys and only the five tones everywhere", () => {
    const tones = new Set(["success", "warning", "danger", "info", "neutral"]);
    for (const domain of STATUS_DOMAINS) {
      for (const [key, meta] of Object.entries(STATUS_MAP[domain])) {
        expect(key).toBe(normalizeStatusKey(key));
        expect(tones.has(meta.tone)).toBe(true);
        expect(meta.label.charAt(0)).toBe(meta.label.charAt(0).toUpperCase());
      }
    }
  });
});

describe("StatusBadge", () => {
  it("renders the canonical label with the tone class and a dot", () => {
    const { container } = render(<StatusBadge domain="payment" status="overdue" />);
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    const chip = container.firstElementChild!;
    expect(chip).toHaveClass("pt-status-chip--danger");
    expect(chip.querySelector(".pt-status-chip__dot")).not.toBeNull();
  });

  it("renders unknown statuses neutrally", () => {
    const { container } = render(<StatusBadge domain="vendor" status="awaiting_kyc" size="sm" />);
    expect(screen.getByText("Awaiting kyc")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("pt-status-chip--neutral", "pt-status-chip--sm");
  });
});
