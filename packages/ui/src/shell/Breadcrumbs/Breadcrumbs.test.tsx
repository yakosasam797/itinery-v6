import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Breadcrumbs } from "./Breadcrumbs";
import type { RenderLink } from "../shared/types";

// jsdom has no layout: every measured label is 8px per character and the nav is `navWidth` wide.
const CHAR = 8;
let navWidth = 1000;
const originalRect = Element.prototype.getBoundingClientRect;
const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");

beforeEach(() => {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const label = this.querySelector("[data-label]")?.getAttribute("data-label") ?? "";
    const separator = this.querySelector(".pt-breadcrumbs__separator") ? 2 * CHAR : 0;
    return { width: label.length * CHAR + separator, height: 20, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} } as DOMRect;
  };
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains("pt-breadcrumbs") ? navWidth : 0;
    },
  });
});

afterEach(() => {
  Element.prototype.getBoundingClientRect = originalRect;
  if (originalClientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", originalClientWidth);
});

const trail = [
  { label: "CRM", href: "/crm" },
  { label: "Vendors", href: "/vendors" },
  { label: "Trailmakers Experiences" },
];

const visibleCrumbs = (nav: HTMLElement) =>
  Array.from(nav.querySelectorAll<HTMLLIElement>(".pt-breadcrumbs__list:not(.pt-breadcrumbs__measure) > li:not([hidden])")).map(
    (li) => li.textContent,
  );

describe("Breadcrumbs", () => {
  it("shows the whole trail when it fits", () => {
    navWidth = 1000;
    render(<Breadcrumbs items={trail} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(visibleCrumbs(nav)).toEqual(["CRM", "Vendors", "Trailmakers Experiences"]);
    expect(within(nav).queryByRole("button", { name: /hidden breadcrumb/ })).not.toBeInTheDocument();
    expect(within(nav).getByText("Trailmakers Experiences")).toHaveAttribute("aria-current", "page");
  });

  it("collapses the first crumbs first, keeping parent + current", () => {
    // Full trail: CRM 24 + Vendors 72 + current 200 = 296. Without CRM: "…" 8 + 72 + 200 = 280.
    navWidth = 285;
    render(<Breadcrumbs items={trail} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(visibleCrumbs(nav)).toEqual(["…", "Vendors", "Trailmakers Experiences"]);
    expect(within(nav).getByRole("button", { name: "Show hidden breadcrumb: CRM" })).toBeInTheDocument();
  });

  it("drops the parent before truncating the current page", () => {
    navWidth = 220;
    render(<Breadcrumbs items={trail} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(visibleCrumbs(nav)).toEqual(["…", "Trailmakers Experiences"]);
    expect(within(nav).getByRole("button", { name: "Show 2 hidden breadcrumbs" })).toBeInTheDocument();
  });

  it("lists hidden crumbs in a menu that activates the product's link", async () => {
    navWidth = 120;
    const user = userEvent.setup();
    const navigate = vi.fn();
    const renderLink: RenderLink = ({ href, children, className, onClick }) => (
      <a
        href={href}
        className={className}
        onClick={(event) => {
          event.preventDefault();
          onClick?.();
          navigate(href);
        }}
      >
        {children}
      </a>
    );
    render(<Breadcrumbs items={trail} renderLink={renderLink} />);
    await user.click(screen.getByRole("button", { name: "Show 2 hidden breadcrumbs" }));
    const menu = screen.getByRole("menu", { name: "Hidden breadcrumbs" });
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["CRM", "Vendors"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Vendors" }));
    expect(navigate).toHaveBeenCalledWith("/vendors");
  });
});
