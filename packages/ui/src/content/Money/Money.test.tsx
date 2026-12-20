import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DateText } from "../DateText/DateText";
import { Money } from "./Money";

describe("Money", () => {
  it("uses Indian grouping and shows paise only when non-zero by default", () => {
    render(
      <>
        <Money value={420100} />
        <Money value={420100.5} tone="danger" />
        <Money value={420100} decimals="always" />
      </>,
    );
    expect(screen.getByText("₹4,20,100")).toHaveClass("pt-money");
    expect(screen.getByText("₹4,20,100.50")).toHaveClass("pt-money--danger");
    expect(screen.getByText("₹4,20,100.00")).toBeInTheDocument();
  });

  it("formats other currencies explicitly", () => {
    render(<Money value={1250} currency="USD" />);
    expect(screen.getByText("$1,250")).toBeInTheDocument();
  });
});

describe("Money size, tone and struck", () => {
  it("defaults to md/default and adds size and muted tone modifiers", () => {
    render(
      <>
        <Money value={1000} />
        <Money value={2000} size="sm" tone="muted" />
        <Money value={3000} size="lg" />
        <Money value={4000} size="xl" />
      </>,
    );
    const md = screen.getByText("₹1,000");
    expect(md.className).toBe("pt-money");
    expect(screen.getByText("₹2,000")).toHaveClass("pt-money--sm", "pt-money--muted");
    expect(screen.getByText("₹3,000")).toHaveClass("pt-money--lg");
    expect(screen.getByText("₹4,000")).toHaveClass("pt-money--xl");
  });

  it("renders a struck amount in <s> and announces it as the previous price", () => {
    render(<Money value={420100} struck tone="muted" size="sm" />);
    const amount = screen.getByText("₹4,20,100");
    expect(amount.tagName).toBe("S");
    const root = amount.parentElement!;
    expect(root).toHaveClass("pt-money", "pt-money--struck", "pt-money--muted", "pt-money--sm");
    expect(root).toHaveTextContent("was ₹4,20,100");
    expect(screen.getByText("was")).toHaveClass("pt-visually-hidden");
  });

  it("strikes compact amounts too, keeping the exact previous price for screen readers", () => {
    render(<Money value={420100} notation="compact" struck />);
    const exact = screen.getByText("was ₹4,20,100");
    expect(exact).toHaveClass("pt-visually-hidden");
    const root = exact.parentElement!;
    expect(root).toHaveAttribute("title", "₹4,20,100");
    const shown = root.querySelector("s[aria-hidden='true']");
    expect(shown?.textContent).toMatch(/^₹4\.2\s?L$/);
  });
});

describe("DateText", () => {
  it("formats civil dates without shifting and instants in IST", () => {
    const { container } = render(
      <>
        <DateText value="2026-12-12" />
        <DateText value="2026-09-17T09:50:00Z" withTime />
      </>,
    );
    const times = container.querySelectorAll("time");
    expect(times[0]).toHaveTextContent("12 Dec 2026");
    expect(times[0]).toHaveAttribute("datetime", "2026-12-12");
    expect(times[1]).toHaveTextContent("17 Sep 2026, 15:20");
  });

  it("pins relative text to `now` (instant, or a civil today read as 12:00 IST)", () => {
    render(
      <>
        <DateText value="2026-09-17T09:50:00Z" relative now="2026-09-17T11:50:00Z" />
        <DateText value="2026-09-26T12:00:00+05:30" relative now="2026-09-28" />
      </>,
    );
    expect(screen.getByText("2 hours ago")).toHaveAttribute("title", "17 Sep 2026, 15:20");
    expect(screen.getByText("2 days ago")).toBeInTheDocument();
  });

  it("falls back to the raw value for invalid input", () => {
    render(<DateText value="someday" />);
    expect(screen.getByText("someday")).toBeInTheDocument();
  });
});

describe("Money compact", () => {
  it("shows the compact amount with the exact amount as title and screen-reader text", () => {
    render(<Money value={420100} notation="compact" />);
    const exact = screen.getByText("₹4,20,100");
    expect(exact).toHaveClass("pt-visually-hidden");
    const root = exact.parentElement!;
    expect(root).toHaveAttribute("title", "₹4,20,100");
    expect(root).toHaveClass("pt-money--compact");
    expect(root.querySelector("[aria-hidden='true']")?.textContent).toMatch(/^₹4\.2\s?L$/);
  });
});

describe("Money masked", () => {
  it("hides the amount everywhere and announces it as hidden", () => {
    const { container } = render(<Money value={420100} notation="compact" size="lg" masked />);
    const root = container.querySelector(".pt-money")!;
    expect(root).toHaveClass("pt-money--masked", "pt-money--lg");
    expect(root.textContent).toBe("••••Amount hidden");
    expect(root.getAttribute("title")).toBeNull();
    expect(root.getAttribute("data-value")).toBeNull();
    expect(container.innerHTML).not.toMatch(/4,20,100|4\.2L/);
  });
});
